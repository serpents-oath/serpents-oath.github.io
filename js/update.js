// A launch-time check for a newer round. The game reads a small file on the site (version.json: {"round", "url"}, and
// optionally "version", the label players see); if it names a round after this build's, a notice shows with a link to
// the download. Nothing is replaced here: the player downloads the new ZIP and extracts it, and the saves (in %APPDATA%
// or the browser) stay where they were.
// Offline, a slow site or a bad file: no notice, and the game carries on as usual.
import { LANG } from './i18n.js';

export const BUILD_ROUND = 51;
// The version players see (Roy 11.11: "call it v1.111126": 1, a dot, the release date 11.11.26). BUILD_ROUND stays the
// internal number (update checks, bug reports' r<round>, HERCULES); the release tag is v<BUILD_VERSION>
// (launcher/build/make-release.sh reads this line) and the launcher shows it from the manifest's game.version.
export const BUILD_VERSION = '1.171126';
const VERSION_URL = 'https://serpents-oath.github.io/version.json';
const SITE_URL = 'https://serpents-oath.github.io/#run';

export async function checkForUpdate(fetchImpl = fetch) {
  // started from the launcher: it already checked, downloaded and verified the newest release before CAMPAIGN
  if (typeof window !== 'undefined' && window.soShell && window.soShell.launcher) return null;
  let info;
  try {
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 4000);
    const res = await fetchImpl(VERSION_URL, { cache: 'no-store', signal: ac.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    info = await res.json();
  } catch {
    return null;
  }
  const round = Number(info?.round);
  if (!Number.isFinite(round) || round <= BUILD_ROUND) return null;
  // the label to show: version.json's "version" when it is a short plain label, else the round (older version.json)
  const label = typeof info.version === 'string' && /^v?[0-9][0-9A-Za-z.-]{0,30}$/.test(info.version) ? info.version.replace(/^v/, '') : String(round);
  showNotice(label, typeof info.url === 'string' && /^https:\/\//.test(info.url) ? info.url : SITE_URL);
  return round;
}

function showNotice(label, url) {
  const he = LANG === 'he', box = document.createElement('div');
  box.setAttribute('role', 'status');
  box.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:9999;display:flex;align-items:center;gap:12px;'
    + 'max-width:calc(100vw - 32px);padding:10px 14px;background:#2b1d13;color:#f3e2b0;border:2px solid #b8893c;border-radius:4px;'
    + 'font:15px/1.4 system-ui,sans-serif;box-shadow:0 4px 0 #1a110b';
  const txt = document.createElement('span');
  txt.textContent = he ? `גרסה ${label} זמינה` : `Version ${label} is out`;
  const link = document.createElement('a');
  link.href = url; link.target = '_blank'; link.rel = 'noopener';
  link.textContent = he ? 'להורדה' : 'Download';
  link.style.cssText = 'color:#ffd27a;font-weight:600;white-space:nowrap';
  const close = document.createElement('button');
  close.type = 'button'; close.textContent = '×'; close.setAttribute('aria-label', he ? 'סגירה' : 'Close');
  close.style.cssText = 'background:none;border:0;color:inherit;font-size:18px;cursor:var(--cur-hand,pointer);padding:0 4px';
  close.onclick = () => box.remove();
  box.append(txt, link, close);
  document.body.append(box);
}
