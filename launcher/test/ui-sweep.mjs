// Shared by test/minsize.test.mjs: loads the launcher's real page (app/ui/index.html) in headless Chromium with a stubbed
// window.soLauncher, puts it in each screen / state the player can reach, and reports what does not fit at a window size:
// clipped or scrolling content, text cut off, controls outside the window or overlapping each other, and parts the CSS
// hides at a size (the media queries that drop the side panel / the clip / the tile captions).
// Needs playwright (PLAYWRIGHT=path to index.mjs, else /opt/node-tools) and a Chromium (CHROMIUM=path, else /opt/pw-browsers).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const UI = path.join(here, '..', 'app', 'ui', 'index.html');

export async function loadPlaywright() {
  const cand = [process.env.PLAYWRIGHT, '/opt/node-tools/node_modules/playwright/index.mjs', '/opt/node-tools/node_modules/playwright/index.js'].filter(Boolean);
  for (const c of cand) { try { if (fs.existsSync(c)) return await import(pathToFileURL(c).href); } catch { /* next */ } }
  try { return await import('playwright'); } catch { return null; }
}
export function chromiumPath() {
  if (process.env.CHROMIUM && fs.existsSync(process.env.CHROMIUM)) return process.env.CHROMIUM;
  const root = '/opt/pw-browsers';
  try {
    for (const d of fs.readdirSync(root).sort().reverse()) {
      if (!/^chromium/.test(d)) continue;
      const p = path.join(root, d, 'chrome-linux', d.startsWith('chromium_headless_shell') ? 'headless_shell' : 'chrome');
      if (fs.existsSync(p)) return p;
    }
  } catch { /* none */ }
  return undefined; // playwright's own
}

// ---------- the models main.js would send ----------
const mk = (over = {}) => ({
  phase: 'ready',
  install: { status: 'ready', dir: 'C:\\Games\\SerpentsOath', round: '33', tag: 'r33', serial: 5, problems: 0 },
  remote: { state: 'ok', round: '33', tag: 'r33', serial: 5, dlSize: 412345678, size: 500000000, error: null },
  job: null, game: { running: false, launching: false, error: null, mode: null },
  hercules: { status: 'ready', code: null, version: '1.2.0', problems: [], detail: null },
  launch: { state: 'IDLE', mode: null, error: null, progress: null, busy: false },
  herculesNotice: null,
  launcher: { version: '1.5.0', latest: null, updateAvailable: false, tooOld: false, self: null, error: null, result: null },
  installPanel: null, settings: { autoUpdate: false }, notice: null, defaultDir: 'C:\\Games',
  account: { status: 'signed-in', username: 'MedusaSlayer', email: 'a@b.co', storage: 'os', remember: true, terms: { version: '1', minAge: 13 } },
  ...over,
});
const acct = (a) => ({ status: 'signed-out', username: null, email: null, storage: 'os', remember: true, terms: { version: '1', minAge: 13 }, ...a });
const NEWS = {
  source: 'live', fetchedAt: '2026-11-02T10:00:00Z',
  entries: [
    { v: '33', date: '2026-11-02', upcoming: false, en: { title: 'The northern roads open', items: ['A new region to explore', 'Fixes for the market', 'Balance changes', 'More'] }, he: { title: 'הדרכים הצפוניות נפתחות', items: ['אזור חדש לחקור', 'תיקונים לשוק', 'איזון', 'עוד'] } },
    { v: '34', date: '2026-11-20', upcoming: true, en: { title: 'The guilds', items: ['Guild halls'] }, he: { title: 'הגילדות', items: ['אולמות'] } },
  ],
};
const dl = (o = {}) => ({ kind: 'install', phase: 'downloading', step: 'game', done: 123456789, total: 412345678, speed: 5234567, retry: 0, ...o });

// A screen: the model (what main.js reports), an optional page action, and `root`: the part that is on top (a dialog covers the rest)
const base = mk();
const newer = { ...base.remote, serial: 6, round: '34' };
const out = acct({ status: 'signed-out' });
// "Sign in / Register" (Roy 09.12): the email step, CONTINUE (the stub answers ok, the address not known), the password step;
// TOREG then takes its "New here? Create an account" to the registration form
const TOPW = "(async () => { document.querySelector('#g-form input[name=email]').value = 'player@example.com'; document.querySelector('#g-form .g-go').click(); await new Promise((r) => setTimeout(r, 80)); })()";
const TOREG = TOPW.replace('})()', "document.querySelector('.g-toreg').click(); })()");
export const SCREENS = [
  { name: 'main: up to date', model: base, main: true },
  { name: 'main: update available', model: mk({ remote: newer }), main: true },
  { name: 'main: not installed', model: mk({ install: { status: 'not-installed' }, hercules: { status: 'unknown' } }), main: true },
  { name: 'main: install panel', model: mk({ install: { status: 'not-installed' }, installPanel: { dir: 'C:\\Users\\player\\Games\\SerpentsOath', check: { ok: true, root: 'C:\\Users\\player\\Games\\SerpentsOath', need: 900000000, free: 90000000000 } } }), panel: true },
  { name: 'main: install panel (long path, no space)', model: mk({ install: { status: 'not-installed' }, installPanel: { dir: 'C:\\Users\\player\\Documents\\My Games\\Serpents Oath\\Campaign', check: { ok: false, reason: 'NO_SPACE', root: 'C:\\Users\\player\\Documents\\My Games\\Serpents Oath\\Campaign\\SerpentsOath', need: 900000000, free: 100000000 } } }), panel: true },
  { name: 'main: install panel (adopt)', model: mk({ install: { status: 'not-installed' }, installPanel: { dir: 'D:\\Games', check: { ok: true, adopt: true, root: 'D:\\Games\\SerpentsOath', need: 0, free: 5e10 } } }), panel: true },
  { name: 'progress: downloading (install)', model: mk({ install: { status: 'not-installed' }, job: dl() }), main: true },
  { name: 'progress: downloading (update, retry)', model: mk({ job: dl({ kind: 'update', retry: 2 }), remote: newer }), main: true },
  { name: 'progress: HERCULES phase', model: mk({ job: dl({ kind: 'install', phase: 'hercules-download', step: 'hercules' }) }), main: true },
  { name: 'progress: installing files', model: mk({ job: dl({ phase: 'installing', done: 120, total: 3400 }) }), main: true },
  { name: 'progress: repair indeterminate', model: mk({ install: { status: 'damaged', problems: 7 }, job: { kind: 'repair', phase: 'planning', done: 0, total: 0 } }), main: true },
  { name: 'progress: launcher self-update (alone)', model: mk({ job: { kind: 'launcher', step: 'launcher', steps: ['launcher'], phase: 'downloading', version: '1.6.0', done: 4e6, total: 90e6, speed: 2e6 } }), main: true },
  { name: 'progress: update, the launcher step (three steps)', model: mk({ remote: newer, job: { kind: 'update', step: 'launcher', steps: ['game', 'hercules', 'launcher'], phase: 'downloading', version: '1.6.0', done: 4e6, total: 90e6, speed: 2e6 } }), main: true },
  { name: 'progress: update, restarting to finish', model: mk({ remote: newer, job: { kind: 'update', step: 'launcher', steps: ['game', 'hercules', 'launcher'], phase: 'restarting', version: '1.6.0', done: 0, total: 0 } }), main: true },
  { name: 'progress: launch check', model: mk({ launch: { busy: true, state: 'HERCULES_CHECKING', mode: 'campaign', progress: { done: 30, total: 100 } }, game: { running: false, launching: true } }), main: true },
  { name: 'status: error with actions', model: mk({ notice: { kind: 'error', code: 'OFFLINE' } }), main: true },
  { name: 'status: launch failed (repair + dismiss)', model: mk({ notice: { kind: 'error', code: 'LAUNCH_FAILED' } }), main: true },
  { name: 'status: damaged', model: mk({ install: { status: 'damaged', problems: 12 } }), main: true },
  { name: 'status: partial (discard + retry)', model: mk({ install: { status: 'partial' }, remote: { ...base.remote, state: 'offline' } }), main: true },
  { name: 'status: missing (locate)', model: mk({ install: { status: 'missing' } }), main: true },
  { name: 'status: update with "play old"', model: mk({ remote: newer }), main: true },
  { name: 'status: HERCULES missing', model: mk({ hercules: { status: 'missing' } }), main: true },
  { name: 'status: playing', model: mk({ game: { running: true, launching: false, mode: 'campaign' } }), main: true },
  { name: 'banner: launcher update ready (UPDATE, no question)', model: mk({ launcher: { ...base.launcher, updateAvailable: true, latest: '1.6.0', self: { ok: true } } }), main: true },
  { name: 'banner: launcher too old (UPDATE for the launcher)', model: mk({ remote: { ...base.remote, state: 'error', error: 'LAUNCHER_TOO_OLD' }, launcher: { ...base.launcher, tooOld: true, latest: '1.6.0', self: { ok: true } } }), main: true },
  { name: 'banner: launcher too old (site)', model: mk({ launcher: { ...base.launcher, tooOld: true, latest: '1.6.0', self: { ok: false, code: 'SU_READONLY' } } }), main: true },
  { name: 'banner: update failed (retry, site, dismiss)', model: mk({ launcher: { ...base.launcher, updateAvailable: true, latest: '1.6.0', self: { ok: true }, error: 'HASH' } }), main: true },
  { name: 'banner: updated', model: mk({ launcher: { ...base.launcher, result: 'updated', version: '1.6.0' } }), main: true },
  { name: 'menu: language', model: base, main: true, act: "document.querySelector('#lang').click()", overlay: '#lang-menu' },
  { name: 'menu: ONLINE', model: base, main: true, act: "document.querySelector('#online-more').click()", overlay: '#online-menu' },
  { name: 'dialog: ONLINE coming soon', model: base, act: "document.querySelector('#modal').hidden = false", root: '#modal' },
  { name: 'dialog: first-launch language', model: base, act: "document.querySelector('#lmodal').hidden = false", root: '#lmodal' },
  { name: 'dialog: HERCULES explained', model: base, act: "document.querySelector('#t-herc').click()", root: '#acmodal' },
  { name: 'dialog: HERCULES launch error', model: mk({ launch: { state: 'ERROR', busy: false, error: { code: 'DAMAGED', details: [{ path: 'js/a.js', problem: 'hash' }, { path: 'js/b.js', problem: 'missing' }], detail: 'x' } } }), act: "document.querySelector('#hm-acts [data-a=details]')?.click()", root: '#hmodal' },
  { name: 'dialog: HERCULES launch error (offline)', model: mk({ remote: { ...base.remote, state: 'offline' }, launch: { state: 'ERROR', busy: false, error: { code: 'VERSION_MISMATCH' } } }), root: '#hmodal' },
  { name: 'dialog: HERCULES notice', model: mk({ herculesNotice: { stage: 'notice', upToDate: true, version: '1.2.0' } }), root: '#hnotice' },
  { name: 'dialog: HERCULES notice verifying', model: mk({ herculesNotice: { stage: 'verifying', progress: { done: 3, total: 9 } } }), root: '#hnotice' },
  { name: 'dialog: HERCULES notice failed', model: mk({ herculesNotice: { stage: 'failed', code: 'DAMAGED', problems: [{ path: 'js/a.js', problem: 'hash' }], detail: 'd' } }), root: '#hnotice' },
  { name: 'gate: sign in', model: mk({ account: out }), gate: true },
  { name: 'gate: sign in (notice)', model: mk({ account: { ...out, notice: 'SESSION_EXPIRED' } }), gate: true },
  { name: 'gate: password', model: mk({ account: out }), gate: true, act: TOPW },
  { name: 'gate: register', model: mk({ account: out }), gate: true, scrolls: true, act: TOREG },
  { name: 'gate: register (errors)', model: mk({ account: out }), gate: true, scrolls: true, act: TOREG.replace('})()', "document.querySelector('#g-form input[name=email]').value = ''; document.querySelector('#g-form .g-go').click(); })()") },
  { name: 'gate: forgot password', model: mk({ account: out }), gate: true, act: TOPW.replace('})()', "document.querySelector('.g-forgot').click(); })()") },
  { name: 'gate: reset (code)', model: mk({ account: out }), gate: true, act: TOPW.replace('})()', "document.querySelector('.g-forgot').click(); })()"), then: mk({ account: { ...out, recovery: { email: 'player@example.com', link: false } } }) },
  { name: 'gate: reset (link)', model: mk({ account: out }), gate: true, act: TOPW.replace('})()', "document.querySelector('.g-forgot').click(); })()"), then: mk({ account: { ...out, recovery: { email: 'a@b.co', link: true } } }) },
  { name: 'gate: finish account (all fields)', model: mk({ account: acct({ status: 'incomplete', email: 'a@b.co', need: { username: true, invite: true, problem: null, birthDate: null, gender: null } }) }), gate: true, scrolls: true },
  { name: 'gate: finish account (terms only)', model: mk({ account: acct({ status: 'incomplete', username: 'Medusa', need: { username: false, invite: false, problem: 'TERMS_OUTDATED', birthDate: '2000-01-01', gender: 'other' } }) }), gate: true },
  { name: 'gate: confirm code', model: mk({ account: acct({ status: 'confirm', confirm: { email: 'player@example.com', from: 'register', resendAt: Date.now() + 60000, sent: true } }) }), gate: true },
  { name: 'gate: checking', model: mk({ account: acct({ status: 'checking', username: 'Medusa' }) }), gate: true },
  { name: 'gate: waiting for the browser', model: mk({ account: out }), gate: true, act: "document.querySelector('#g-wait').hidden = false", root: '#g-wait' },
  { name: 'dialog: Terms reader', model: mk({ account: out }), act: TOREG.replace('})()', "document.querySelector('.g-link[data-doc=terms]').click(); })()"), root: '#legal' },
  { name: 'dialog: change name', model: base, act: "document.querySelector('#b-acct').click()", root: '#nmodal' },
  { name: 'dialog: change name (an error on the field)', model: base, act: "document.querySelector('#b-acct').click(); document.querySelector('#n-in').value = '9'; document.querySelector('#n-ok').click()", root: '#nmodal' },
  { name: 'dialog: change name (waiting for the 3 months)', model: mk({ account: { ...base.account, nameChangeAt: '2099-02-18T10:00:00Z' } }), act: "document.querySelector('#b-acct').click()", root: '#nmodal' },
  { name: 'footer: offline account', model: mk({ account: { ...base.account, status: 'offline', username: 'Medusa99' }, hercules: { status: 'damaged' } }), main: true },
];
export const LANGS = ['en', 'he', 'es'];

// ---------- in the page: what does not fit among what is on top now (root: a selector, or null for the whole page) ----------
function inspect({ root, overlay, expectMain, expectPanel, expectGate, scrollsOk }) {
  const out = [];
  const SCROLLS_OK = !!scrollsOk;
  const W = innerWidth, H = innerHeight, tol = 1.5;
  const vis = (e) => {
    for (let n = e; n && n !== document.documentElement; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.display === 'none' || s.visibility === 'hidden' || n.hidden || +s.opacity === 0) return false;
    }
    return true;
  };
  const name = (e) => { let s = e.tagName.toLowerCase(); if (e.id) s += '#' + e.id; else if (e.className && typeof e.className === 'string') s += '.' + e.className.trim().split(/\s+/).join('.'); const t = (e.textContent || '').trim().slice(0, 18); return s + (t ? ` "${t}"` : ''); };
  const scope = root ? document.querySelector(root) : document.body;
  // parts that may scroll by design (the news, the legal text, the details list) or are fed by the network (news lines)
  const SCROLLER = '.news-list, .legal-body, .h-det';
  const NOCHECK = '.vh, video, .m-bg, .g-bg, .tile-art, .sl, .medal, .show-fr, svg, .pbar i';
  const els = [...scope.querySelectorAll('*')].filter((e) => !e.closest(NOCHECK) && !e.closest(SCROLLER) && vis(e) && e.getClientRects().length);
  if (root) els.unshift(scope);
  const R = (e) => e.getBoundingClientRect();
  const inter = (a, b) => [Math.min(a.right, b.right) - Math.max(a.left, b.left), Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)];
  // 1. inside the window
  for (const e of els) {
    const r = R(e);
    if (r.width === 0 || r.height === 0) continue;
    if (SCROLLS_OK && e.closest('#g-card') && e.id !== 'g-card') continue;
    if (r.left < -tol || r.top < -tol || r.right > W + tol || r.bottom > H + tol) out.push(`outside the window: ${name(e)} [${Math.round(r.left)},${Math.round(r.top)} .. ${Math.round(r.right)},${Math.round(r.bottom)}] in ${W}x${H}`);
  }
  // 2. clipped by an ancestor / needs scrolling / text cut off
  for (const e of els) {
    const r = R(e);
    if (r.width === 0 && e.scrollWidth > 0 && e.textContent.trim() && /hidden|clip/.test(getComputedStyle(e).overflowX)) { out.push(`text squeezed to nothing: ${name(e)}`); continue; }
    if (r.width === 0 || r.height === 0) continue;
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const pr = R(p);
      const cx = s.overflowX !== 'visible' ? Math.max(0, pr.left - r.left, r.right - pr.right) : 0;
      const cy = s.overflowY !== 'visible' ? Math.max(0, pr.top - r.top, r.bottom - pr.bottom) : 0;
      if (p.id === 'g-card' && SCROLLS_OK && cy > tol && cx <= tol) break; // (the long forms scroll inside their card)
      if (cx > tol || cy > tol) { out.push(`clipped by ${name(p)}: ${name(e)} (${Math.round(Math.max(cx, cy))}px)`); break; }
    }
    const s = getComputedStyle(e);
    if (e.clientWidth > 0 && e.clientHeight > 0 && e !== document.body) {
      const ox = e.scrollWidth - e.clientWidth, oy = e.scrollHeight - e.clientHeight;
      if (ox > tol && s.overflowX !== 'visible') out.push(`${/ellipsis/.test(s.textOverflow) ? 'text truncated' : 'content cut off'} horizontally: ${name(e)} (${ox}px)`);
      else if (ox > 3 && e.children.length === 0 && e.textContent.trim()) out.push(`text overflows its box: ${name(e)} (${ox}px)`);
      if (oy > tol && /(auto|scroll)/.test(s.overflowY) && !(e.id === 'g-card' && SCROLLS_OK)) out.push(`needs scrolling: ${name(e)} (${oy}px hidden)`);
      else if (oy > 3 && s.overflowY === 'hidden') out.push(`text/content cut off vertically: ${name(e)} (${oy}px)`);
    }
  }
  // 3. controls and text blocks over each other (open menus are meant to float: only their own items are compared)
  const SEL = 'button, input, select, textarea, a, h1, h2, h3, p, dt, dd, label, .st-line, .st-meta, .ver, .pbar, .phases li, li, figcaption, output';
  const keep = els.filter((e) => e.matches(SEL) && !e.closest('.tile, .lmenu, .onl-menu') && !(SCROLLS_OK && e.closest('#g-card')) && R(e).width > 0 && R(e).height > 0);
  for (let i = 0; i < keep.length; i++) for (let j = i + 1; j < keep.length; j++) {
    const a = keep[i], b = keep[j];
    if (a.contains(b) || b.contains(a)) continue;
    const [ox, oy] = inter(R(a), R(b));
    if (ox > 2 && oy > 2) out.push(`overlap: ${name(a)} x ${name(b)} (${Math.round(ox)}x${Math.round(oy)})`);
  }
  if (overlay) {
    const items = [...document.querySelectorAll(overlay + ' button')].filter(vis);
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) { const [ox, oy] = inter(R(items[i]), R(items[j])); if (ox > 2 && oy > 2) out.push(`overlap in menu: ${name(items[i])} x ${name(items[j])}`); }
    const m = document.querySelector(overlay), mr = R(m);
    if (mr.left < -tol || mr.top < -tol || mr.right > W + tol || mr.bottom > H + tol) out.push(`menu outside the window: ${overlay}`);
  }
  for (const t of els.filter((e) => e.matches('.tile'))) {
    const tr = R(t), parts = [...t.querySelectorAll('.tile-h, .tile-p, .tile-badge, .sl-dots')].filter(vis);
    for (const e of parts) { const r = R(e); if (r.left < tr.left - tol || r.right > tr.right + tol || r.top < tr.top - tol || r.bottom > tr.bottom + tol) out.push(`tile part outside its tile: ${name(e)}`); }
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) { if (parts[i].contains(parts[j]) || parts[j].contains(parts[i])) continue; const [ox, oy] = inter(R(parts[i]), R(parts[j])); if (ox > 2 && oy > 2) out.push(`overlap in tile: ${name(parts[i])} x ${name(parts[j])}`); }
    for (const p of t.querySelectorAll('.tile-p')) if (vis(p) && p.scrollHeight > p.clientHeight + tol) out.push(`tile caption cut: ${name(p)}`);
  }
  const pp = document.querySelector('#pp'), cap = document.querySelector('#show-cap');
  if (expectMain && pp && cap && vis(pp) && vis(cap) && cap.textContent.trim()) { const [ox, oy] = inter(R(pp), R(cap)); if (ox > 2 && oy > 2) out.push('overlap: play button x clip caption'); }
  // 4. parts the page drops at this size
  const shown = (sel) => { const e = document.querySelector(sel); return !!e && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; };
  if (expectMain) {
    const must = ['#side', '#news-list', '#tiles', '#t-forum', '#t-wiki', '#t-shots', '#t-herc', '.tile-p', '#learn', '#exit', '#auto-upd', '#lang', '#w-min', '#w-max', '#w-close', '#logo-h'];
    if (!expectPanel) must.push('#show', '#status-text', '#modes', '#primary', '#online', '#online-more'); else must.push('#ipanel', '#ip-change', '#ip-locate', '#ip-cancel', '#ip-go', '#ip-path');
    for (const sel of must) if (!shown(sel)) out.push(`hidden at this size: ${sel}`);
  }
  if (expectGate) for (const sel of ['#g-card', '.g-crest', '#g-h', '#g-form']) if (!shown(sel)) out.push(`hidden at this size: ${sel}`);
  // 5. the page itself must not scroll
  const de = document.documentElement;
  if (de.scrollWidth > W + tol || de.scrollHeight > H + tol || document.body.scrollHeight > H + tol) out.push(`page overflows: ${de.scrollWidth}x${de.scrollHeight} (body ${document.body.scrollHeight}) in ${W}x${H}`);
  return [...new Set(out)];
}

const STUB = ({ model, news, lang }) => {
  try { localStorage.setItem('so-launcher-lang', lang); localStorage.setItem('serpents-oath-lang', lang); } catch { /* none */ }
  let cb = null;
  window.__push = (m) => cb && cb(m);
  window.soLauncher = {
    hello: async () => ({ version: '1.5.0', platform: 'win32', locale: 'en', systemLangs: [], clips: [], mediaBase: '', test: false, model }),
    news: async () => news,
    action: async () => ({ ok: true }), win: () => {}, auth: async () => ({ ok: true }), setLang: () => {},
    onModel: (f) => { cb = f; }, onWin: () => {},
  };
};

export class Sweep {
  async open() {
    const pw = await loadPlaywright();
    if (!pw) throw new Error('no playwright');
    const chromium = pw.chromium || pw.default.chromium;
    this.browser = await chromium.launch({ executablePath: chromiumPath(), args: ['--no-sandbox', '--allow-file-access-from-files'] });
    return this;
  }
  async close() { await this.browser?.close(); }
  // what does not fit, for one screen in one language at one window size ([] = it all fits)
  async check(screen, lang, width, height) {
    const ctx = await this.browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', deviceScaleFactor: 1, bypassCSP: true });
    try {
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push('page error: ' + e.message));
      await page.addInitScript(STUB, { model: screen.model, news: NEWS, lang });
      await page.goto(pathToFileURL(UI).href);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForFunction(() => document.querySelector('#news-list') && document.querySelector('#news-list').getAttribute('aria-busy') !== 'true', null, { timeout: 5000 }); // the news comes in after 400 ms
      if (screen.act) { await page.evaluate(screen.act); await page.waitForTimeout(40); }
      if (screen.then) { await page.evaluate((m) => window.__push(m), screen.then); await page.waitForTimeout(40); }
      await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });
      const problems = await page.evaluate(inspect, { root: screen.root || null, overlay: screen.overlay || null, expectMain: !!(screen.main || screen.panel), expectPanel: !!screen.panel, expectGate: !!screen.gate, scrollsOk: !!screen.scrolls });
      return [...errors, ...problems];
    } finally { await ctx.close(); }
  }
}

// every screen in every language at one window size, four at a time: { 'screen / lang': [problems] } for those that do not fit
export async function sweepSize(sw, width, height, { screens = SCREENS, langs = LANGS, jobs = 4 } = {}) {
  const todo = screens.flatMap((sc) => langs.map((l) => [sc, l])), bad = {};
  await Promise.all(Array.from({ length: jobs }, async () => {
    for (let t; (t = todo.shift());) { const p = await sw.check(t[0], t[1], width, height); if (p.length) bad[`${t[0].name} / ${t[1]}`] = p; }
  }));
  return bad;
}
