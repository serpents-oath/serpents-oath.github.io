'use strict';
// Every address the launcher talks to, in one place. All of them were taken from the project itself:
//   - the official site (js/update.js VERSION_URL/SITE_URL, the site repo's CNAME-less GitHub Pages name),
//   - the release source (the site repo's GitHub Releases, which the site's download buttons already use),
//   - the news source (the site's updates.js, the structured window.UPDATES list the site renders its board from),
//   - the gameplay clips (the site's assets/clip-*.webm|mp4|jpg, recorded from the game by tools/site/record.mjs).
// Nothing here is a secret. The manifest public key lives in trust.json next to the app (see build/), never a private key.

const REPO = 'serpents-oath/serpents-oath.github.io';
const SITE = 'https://serpents-oath.github.io/';

const OFFICIAL = Object.freeze({
  site: SITE,
  learnMore: SITE,
  launcherDownload: SITE + '#run',
  newsUrl: SITE + 'updates.js',
  newsPage: SITE + '#updates',
  // the main screen's tiles (Roy 2.11): the site's forum and wiki
  forumPage: SITE + 'forum.html',
  wikiPage: SITE + 'wiki.html',
  mediaBase: SITE + 'assets/',
  repo: REPO,
  // "latest" = the newest published (non-draft, non-prerelease) release: the stable channel
  manifestUrl: `https://github.com/${REPO}/releases/latest/download/game-manifest.json`,
  // every file URL inside a manifest must start with this (a release of our own repo)
  assetPrefix: `https://github.com/${REPO}/releases/download/`,
  // hosts a request may end up on after GitHub's redirects (release files are served from these)
  allowedHosts: ['github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com', 'serpents-oath.github.io'],
  // the account (Roy 30.10: the sign-in is the launcher's first page): the game's own Supabase project, the same two public
  // values as js/online/config.js (launcher/test/account.test.mjs checks they agree). Never the service_role key here.
  supabaseUrl: 'https://exyixhjorhrzunnrxqjs.supabase.co',
  supabaseKey: 'sb_publishable_aR8BdNa0VGdx3DL6hlOKfA_kso_gZV_',
});

// The real gameplay clips shown in the launcher's showcase: the same four the site shows under "About".
const CLIPS = Object.freeze([
  { name: 'clip-ride', he: 'Val רוכבת על סוס מלחמה מברונזה, החוצה משערי אתונה', en: 'Val rides out of the gates of Athens on her bronze warhorse' },
  { name: 'clip-fight', he: 'קרב מול להקה: חרב, מגן וכישורים', en: 'A fight against a pack: sword, shield and skills' },
  { name: 'clip-story', he: 'טרטרוס: קאמפה, השומרת, פוגשת את Val', en: 'Tartarus: Kampe, the warden, meets Val' },
  { name: 'clip-inventory', he: 'התיק: נשקים, שריון וסטים לפי נדירות', en: 'The satchel: weapons, armour and sets by rarity' },
]);

// makeConfig({ testBase }) - testBase (e.g. http://127.0.0.1:4567/) points every URL at a local mock server.
// The Electron main process only passes testBase when the app is NOT packaged (a development run), so a shipped
// launcher always talks to the official addresses over HTTPS.
function makeConfig(opts = {}) {
  const base = opts.testBase ? String(opts.testBase).replace(/\/?$/, '/') : null;
  // testAuth: a fake Supabase on loopback (launcher/test/fake-auth.mjs); development runs only, like testBase
  const auth = opts.testAuth && /^http:\/\/127\.0\.0\.1:\d+\/?$/.test(opts.testAuth) ? { supabaseUrl: String(opts.testAuth).replace(/\/$/, ''), supabaseKey: 'test-publishable-key' } : {};
  if (!base) return { ...OFFICIAL, ...auth, test: !!auth.supabaseUrl, clips: CLIPS };
  const u = new URL(base);
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('bad test base');
  if (u.protocol === 'http:' && !['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)) throw new Error('http test base must be loopback');
  return {
    ...OFFICIAL,
    test: true,
    clips: CLIPS,
    learnMore: OFFICIAL.learnMore, // LEARN MORE always opens the real site, even in a test run
    newsUrl: base + 'site/updates.js',
    mediaBase: opts.testMedia === false ? OFFICIAL.mediaBase : base + 'site/assets/',
    manifestUrl: base + 'releases/latest/download/game-manifest.json',
    assetPrefix: base + 'releases/download/',
    allowedHosts: [u.host],
    allowHttp: u.protocol === 'http:',
    ...auth,
  };
}

// Is this URL one the launcher may fetch? HTTPS on an allowed host (or the loopback mock in a test run).
function urlAllowed(cfg, url) {
  let u;
  try { u = new URL(url); } catch { return false; }
  if (u.username || u.password) return false;
  if (u.protocol === 'https:') return cfg.allowedHosts.includes(u.host) || cfg.allowedHosts.includes(u.hostname);
  if (u.protocol === 'http:' && cfg.allowHttp) return cfg.allowedHosts.includes(u.host);
  return false;
}

module.exports = { OFFICIAL, CLIPS, makeConfig, urlAllowed, REPO };
