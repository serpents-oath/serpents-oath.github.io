// Drive the real launcher (Electron, development run of launcher/app) against the local mock release server.
// Needs: an Electron binary for this OS (ELECTRON=path), playwright-core (PLAYWRIGHT=path to index.mjs), a display
// (run under xvfb-run on a headless Linux box).
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MockServer, tmpdir, RELEASE_TOOL } from './helpers.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
export const APP = path.join(here, '..', 'app');
export const ELECTRON = process.env.ELECTRON;
const PW = process.env.PLAYWRIGHT;
if (!ELECTRON || !PW) throw new Error('set ELECTRON and PLAYWRIGHT');
const { _electron } = await import(PW);

export const SITE = process.env.SITE_DIR || '/home/claude/wt/site-r33';
export const PLATFORMS = 'win32-x64,darwin-arm64,darwin-x64,linux-x64';

// A mock "GitHub + site": releases/download/<tag>/..., releases/latest/download/... (302), site/updates.js, site/assets/clip-*
// port: a fixed one (default SO_TEST_PORT, else any free port), for a shared box that keeps each run to its own ports
export async function startWorld({ withClips = true, port = +(process.env.SO_TEST_PORT || 0) } = {}) {
  const root = await tmpdir('so-world');
  const server = await new MockServer(root).start(port);
  await fsp.mkdir(path.join(root, 'site', 'assets'), { recursive: true });
  await fsp.copyFile(path.join(SITE, 'updates.js'), path.join(root, 'site', 'updates.js'));
  if (withClips) for (const f of fs.readdirSync(path.join(SITE, 'assets')).filter((n) => /^clip-.*\.(webm|jpg)$/.test(n))) await fsp.copyFile(path.join(SITE, 'assets', f), path.join(root, 'site', 'assets', f));
  return server;
}

// Publish a release made from a content folder, signed with the given private key (the real release tool).
export async function publish(server, { content, tag, round, key, serial, launcherLatest = '1.0.0', launcherMin = '1.0.0' }) {
  const out = path.join(server.root, 'releases', 'download', tag);
  const base = server.base + 'releases/download/';
  execFileSync(process.execPath, [RELEASE_TOOL, 'pack', '--content', content, '--out', out, '--tag', tag, '--round', String(round), '--asset-base', base, '--platforms', PLATFORMS, '--launcher-latest', launcherLatest, '--launcher-min', launcherMin]);
  execFileSync(process.execPath, [RELEASE_TOOL, 'finalize', '--dir', out, '--key', key, '--asset-base', base, '--serial', String(serial)]);
  server.latestTag = tag;
  return out;
}

// The HERCULES Anti-Cheat package (the repo's hercules/: hercules.json and the files it lists) into a content folder's
// hercules/, as launcher/build/build-content.mjs ships it. Every release a launcher 1.3+ installs carries it: without it
// the install's second phase (and so the launch gate) fails. tag: true also loads the runtime in the page's index.html.
export const HERCULES_PKG = path.join(here, '..', '..', 'hercules');
export function addHercules(content, { tag = false, edit } = {}) {
  const pkg = JSON.parse(fs.readFileSync(path.join(HERCULES_PKG, 'hercules.json'), 'utf8'));
  const out = path.join(content, 'hercules');
  fs.mkdirSync(out, { recursive: true });
  for (const f of pkg.files) fs.copyFileSync(path.join(HERCULES_PKG, f.path), path.join(out, f.path));
  fs.writeFileSync(path.join(out, 'hercules.json'), JSON.stringify(edit ? edit(pkg) || pkg : pkg, null, 1) + '\n');
  const idx = path.join(content, 'index.html');
  if (tag && fs.existsSync(idx)) { const h = fs.readFileSync(idx, 'utf8'); if (!h.includes('hercules-runtime.js')) fs.writeFileSync(idx, h.replace(/<script/, '<script src="hercules/hercules-runtime.js"></script><script')); }
  return pkg;
}

// account: false (the default) starts with the account page skipped (SO_LAUNCHER_NO_ACCOUNT), as the older runs expect;
// e2e-account.mjs passes true and its own fake Supabase Auth (SO_LAUNCHER_TEST_AUTH)
export async function launch({ server, userData, defaultDir, pick, env = {}, askLang = false, account = false }) {
  const app = await _electron.launch({
    executablePath: ELECTRON,
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', APP],
    env: {
      ...process.env,
      SO_LAUNCHER_TEST_BASE: server ? server.base : 'http://127.0.0.1:9/',
      SO_LAUNCHER_USERDATA: userData,
      SO_LAUNCHER_DEFAULT_DIR: defaultDir,
      ...(pick ? { SO_LAUNCHER_PICK: pick } : {}),
      ...(account ? {} : { SO_LAUNCHER_NO_ACCOUNT: '1' }),
      ...env,
    },
    timeout: 60000,
  });
  const page = await app.firstWindow({ timeout: 60000 });
  await page.waitForSelector('#primary', { timeout: 30000, state: account ? 'attached' : 'visible' }); // (the account page hides the main view)
  // v31b: a launcher with no language yet asks once (a dialog over everything); the runs answer English unless told not to
  if (!askLang) { await page.waitForFunction(() => document.querySelector('#lang-cur')?.textContent, null, { timeout: 30000 }); if (await page.isVisible('#lmodal')) await page.click('#lmodal [data-l=en]'); }
  return { app, page };
}

export async function waitFor(fn, { timeout = 60000, every = 150, what = 'condition' } = {}) {
  const t0 = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - t0 > timeout) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, every));
  }
}

export const ui = (page) => page.evaluate(() => ({
  primary: document.querySelector('#primary-t').textContent, sub: document.querySelector('#primary-s').textContent,
  kind: document.querySelector('#primary').dataset.kind, disabled: document.querySelector('#primary').disabled,
  status: document.querySelector('#status-text').textContent, tone: document.querySelector('#status').dataset.tone,
  meta: document.querySelector('#st-meta').textContent, panel: !document.querySelector('#ipanel').hidden,
  herc: document.querySelector('#ph-herc') ? document.querySelector('#ph-herc').dataset.st : '', modal: !document.querySelector('#hmodal').hidden, notice: !document.querySelector('#hnotice').hidden, dir: document.documentElement.dir,
  bar: document.querySelector('#pbar-fill').style.width, news: document.querySelectorAll('.n-item .n-title').length,
}));

// The HERCULES notice: since Roy 07.11 it no longer follows a finished install / update (HERCULES is verified inside the
// job); it comes up only when that check FAILS. Passes a notice that is up ("Continue to HERCULES verification", then OK)
// and returns false when none was up, which is now the normal case.
export async function passHerculesNotice(page, { timeout = 180000 } = {}) {
  if (!(await page.isVisible('#hnotice'))) return false;
  await page.click('#hn-acts [data-a=hercules-verify]');
  await page.waitForSelector('#hnotice[data-stage=verified] #hn-acts [data-a=hercules-notice-close]', { timeout });
  await page.click('#hn-acts [data-a=hercules-notice-close]');
  await page.waitForSelector('#hnotice', { state: 'hidden', timeout });
  return true;
}
