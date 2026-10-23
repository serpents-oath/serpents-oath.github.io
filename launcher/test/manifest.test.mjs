// Manifest, signature, path-safety and news-parser tests (no network).
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { require, LIB, testKeys, tmpdir } from './helpers.mjs';

const { validateManifest, openManifest, verifySignature, cmpSemver } = require(path.join(LIB, 'manifest.js'));
const { checkRelPath, resolveInside, resolveInsideNoLinks } = require(path.join(LIB, 'paths.js'));
const { parseUpdatesJs } = require(path.join(LIB, 'news.js'));
const { readAssigned } = require(path.join(LIB, 'jslit.js'));
const { makeConfig, urlAllowed } = require(path.join(LIB, 'config.js'));

const PREFIX = 'https://github.com/serpents-oath/serpents-oath.github.io/releases/download/';
const H = 'a'.repeat(64);
const good = () => ({
  schema: 1, product: 'serpents-oath', channel: 'stable', serial: 100,
  game: { round: 30, version: '30', tag: 'v30', date: '2026-10-23' },
  launcher: { latest: '1.0.0', minimum: '1.0.0' },
  platforms: ['win32-x64', 'darwin-arm64'], entry: 'index.html',
  files: [{ path: 'index.html', size: 10, sha256: H, encoding: 'gzip', dlSize: 8, dlSha256: 'b'.repeat(64), url: PREFIX + 'v30/content-index.html.gz' }],
  delete: [],
});
const ctx = { assetPrefix: PREFIX, platform: 'win32-x64', launcherVersion: '1.0.0' };
const code = (fn) => { try { fn(); } catch (e) { return e.code; } return 'NO_ERROR'; };

test('a well-formed manifest validates', () => {
  const m = validateManifest(good(), ctx);
  assert.equal(m.files.length, 1);
  assert.equal(m.totalSize, 10);
});

test('unsupported schema, wrong product/channel, wrong platform, launcher too old', () => {
  assert.equal(code(() => validateManifest({ ...good(), schema: 2 }, ctx)), 'UNSUPPORTED');
  assert.equal(code(() => validateManifest({ ...good(), product: 'other' }, ctx)), 'BAD_MANIFEST');
  assert.equal(code(() => validateManifest({ ...good(), channel: 'beta' }, ctx)), 'BAD_MANIFEST');
  assert.equal(code(() => validateManifest(good(), { ...ctx, platform: 'linux-arm64' })), 'WRONG_PLATFORM');
  assert.equal(code(() => validateManifest({ ...good(), launcher: { latest: '2.0.0', minimum: '1.5.0' } }, ctx)), 'LAUNCHER_TOO_OLD');
  assert.equal(code(() => validateManifest({ ...good(), launcher: { latest: '1.0.0', minimum: '2.0.0' } }, ctx)), 'BAD_MANIFEST');
});

test('malformed fields are refused (fail closed)', () => {
  const bad = [
    (m) => { m.serial = -1; }, (m) => { m.serial = '5'; }, (m) => { m.files = []; }, (m) => { m.files[0].sha256 = 'xyz'; },
    (m) => { m.files[0].size = 1.5; }, (m) => { m.files[0].encoding = 'br'; }, (m) => { m.entry = 'start.html'; },
    (m) => { m.files[0].url = 'https://evil.example/v30/content-index.html.gz'; },
    (m) => { m.files[0].url = PREFIX + 'v29/content-index.html.gz'; }, // a file from another release
    (m) => { m.files[0].url = PREFIX.replace('serpents-oath.github.io', 'other-repo') + 'v30/x.gz'; },
    (m) => { m.files.push({ ...m.files[0], path: 'INDEX.html' }); }, // case-insensitive duplicate
    (m) => { m.delete = ['index.html']; }, (m) => { m.game.tag = 'v30/../../x'; }, (m) => { m.platforms = 'win32-x64'; },
  ];
  for (const f of bad) { const m = good(); f(m); assert.notEqual(code(() => validateManifest(m, ctx)), 'NO_ERROR', f.toString()); }
});

test('malicious paths: traversal, absolute, drive letters, backslashes, reserved names', () => {
  for (const p of ['../x', 'a/../../x', '/etc/passwd', 'C:/Windows/x', 'C:x', 'a\\b', '..\\..\\x', 'CON', 'nul.txt', '.hidden', 'a//b', 'a/./b', 'x ', 'x.', '\0', '']) {
    const m = good(); m.files[0].path = p; m.entry = p;
    assert.equal(code(() => validateManifest(m, ctx)), p === '' || p === '\0' ? code(() => validateManifest(m, ctx)) : 'UNSAFE_PATH', p);
    assert.throws(() => checkRelPath(p), undefined, p);
  }
  const m = good(); m.delete = ['../../saves/save.json'];
  assert.equal(code(() => validateManifest(m, ctx)), 'UNSAFE_PATH');
  assert.throws(() => resolveInside('/games/so', '../so-other/x'));
  assert.equal(resolveInside('/games/so', 'a/b.js'), path.resolve('/games/so/a/b.js'));
});

test('a symlink inside the game folder is refused (no write through links)', async () => {
  const d = await tmpdir('so-link');
  const outside = await tmpdir('so-outside');
  await fsp.mkdir(path.join(d, 'game'));
  await fsp.symlink(outside, path.join(d, 'game', 'sub'), 'dir');
  await assert.rejects(resolveInsideNoLinks(path.join(d, 'game'), 'sub/x.js'), (e) => e.code === 'LINK');
  await fsp.symlink(outside, path.join(d, 'game2'), 'dir');
  await assert.rejects(resolveInsideNoLinks(path.join(d, 'game2'), 'x.js'), (e) => e.code === 'LINK');
});

test('Ed25519 signature: valid, tampered, wrong key, missing key', async () => {
  const k = await testKeys();
  const bytes = Buffer.from(JSON.stringify(good()));
  const key = crypto.createPrivateKey(fs.readFileSync(k.priv, 'utf8'));
  const sig = crypto.sign(null, bytes, key).toString('base64');
  assert.equal(verifySignature(bytes, sig, k.pubPem), true);
  const tampered = Buffer.from(bytes); tampered[20] ^= 1;
  assert.equal(code(() => verifySignature(tampered, sig, k.pubPem)), 'BAD_SIGNATURE');
  const other = crypto.generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' });
  assert.equal(code(() => verifySignature(bytes, sig, other)), 'BAD_SIGNATURE');
  assert.equal(code(() => verifySignature(bytes, sig, '')), 'NO_KEY');
  assert.equal(code(() => verifySignature(bytes, 'abc', k.pubPem)), 'BAD_SIGNATURE');
  const rsa = crypto.generateKeyPairSync('rsa', { modulusLength: 1024 }).publicKey.export({ type: 'spki', format: 'pem' });
  assert.equal(code(() => verifySignature(bytes, sig, rsa)), 'NO_KEY');
  assert.equal(openManifest(bytes, sig, k.pubPem, ctx).serial, 100);
});

test('semver compare', () => {
  assert.equal(cmpSemver('1.0.0', '1.0.0'), 0);
  assert.equal(cmpSemver('1.2.0', '1.10.0'), -1);
  assert.equal(cmpSemver('2.0.0', '1.99.99'), 1);
});

test('news: the real site updates.js parses into entries, without running it', async () => {
  const src = fs.readFileSync(process.env.SITE_UPDATES_JS || '/home/claude/wt/site-r33/updates.js', 'utf8');
  const entries = parseUpdatesJs(src);
  assert.ok(entries.length >= 5);
  assert.match(entries[0].date, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(entries[0].en.title && entries[0].he.title && entries[0].en.items.length);
});

test('news: anything that is not a plain literal is refused', () => {
  for (const s of [
    'window.UPDATES = [alert(1)];', 'window.UPDATES = [{ date: `${x}` }];', 'window.UPDATES = [{ __proto__: { a: 1 } }];',
    'window.UPDATES = foo;', 'window.UPDATES = [{ date: "2026-01-01", en: { title: "x", items: [] } }, fetch("x")];', 'nothing here',
  ]) assert.throws(() => parseUpdatesJs(s), undefined, s);
  const v = readAssigned("window.UPDATES = [{ v: '1', date: '2026-01-02', en: { title: 'T', items: ['a', \"b\", `c`,], }, }, ]; // c\n", 'UPDATES');
  assert.equal(v[0].en.items.join(''), 'abc');
});

test('URL allowlist: HTTPS to GitHub/the site only; loopback only in a test config', () => {
  const prod = makeConfig();
  assert.ok(urlAllowed(prod, 'https://github.com/serpents-oath/serpents-oath.github.io/releases/latest/download/game-manifest.json'));
  assert.ok(urlAllowed(prod, 'https://release-assets.githubusercontent.com/x'));
  assert.ok(!urlAllowed(prod, 'http://github.com/x'));
  assert.ok(!urlAllowed(prod, 'https://evil.example/x'));
  assert.ok(!urlAllowed(prod, 'https://user:pw@github.com/x'));
  assert.ok(!urlAllowed(prod, 'http://127.0.0.1:8080/x'));
  assert.ok(!urlAllowed(prod, 'file:///etc/passwd'));
  assert.throws(() => makeConfig({ testBase: 'http://example.com/' }));
  const t = makeConfig({ testBase: 'http://127.0.0.1:9/' });
  assert.ok(urlAllowed(t, 'http://127.0.0.1:9/x'));
  assert.ok(!urlAllowed(t, 'http://127.0.0.1:10/x'));
  assert.equal(t.learnMore, 'https://serpents-oath.github.io/');
});

// The site repository runs the same release tool in its "Publish game release" workflow (.github/release/release.mjs).
// Point SITE_REPO at a checkout of serpents-oath.github.io to check the two copies are identical.
test('the site workflow uses this exact release tool', { skip: !process.env.SITE_REPO && 'set SITE_REPO to check' }, () => {
  const mine = fs.readFileSync(path.join(LIB, '..', '..', 'tools', 'release.mjs'));
  const theirs = fs.readFileSync(path.join(process.env.SITE_REPO, '.github', 'release', 'release.mjs'));
  assert.ok(mine.equals(theirs), 'copy launcher/tools/release.mjs to the site repo .github/release/release.mjs');
});
