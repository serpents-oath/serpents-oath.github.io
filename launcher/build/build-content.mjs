#!/usr/bin/env node
// Build the game content the launcher installs: the same game as the single-file build (~/dev/build_single.py:
// esbuild IIFE bundle + style.css + the latin/hebrew font faces inlined), but as separate files so an update only
// downloads what changed:
//   index.html  the page shell (tiny)            fonts.css  @font-face rules with the fonts inlined (rarely changes)
//   style.css   the game's stylesheet            game.js    the bundled game code (changes most rounds)
// Classic <script src> and <link rel=stylesheet> load fine from file:// (the launcher opens index.html from disk);
// fonts stay inlined because Chromium refuses @font-face files over file://.
//
//   node build-content.mjs --game /path/to/game --out DIR [--esbuild PATH] [--fonts DIR]
// Prints the round (from js/update.js BUILD_ROUND) on the last line as ROUND=<n>.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const GAME = path.resolve(opt('game', path.join(here, '..', '..')));
const OUT = path.resolve(opt('out', path.join(os.tmpdir(), 'so-content')));
const ESBUILD = opt('esbuild', path.join(os.homedir(), 'dev', 'node_modules', '.bin', 'esbuild'));
const FONTS = opt('fonts', path.join(os.homedir(), 'dev', 'fonts'));

const die = (m) => { console.error('ERROR: ' + m); process.exit(1); };
if (!fs.existsSync(path.join(GAME, 'js', 'main.js'))) die(`not the game folder: ${GAME}`);
if (!fs.existsSync(ESBUILD)) die(`esbuild not found at ${ESBUILD} (pass --esbuild)`);
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// 1. the game code: exactly the bundle command of the single-file build
execFileSync(ESBUILD, [path.join(GAME, 'js', 'main.js'), '--bundle', '--format=iife', '--minify', '--log-level=warning', `--outfile=${path.join(OUT, 'game.js')}`], { stdio: 'inherit' });
// 1b. cores (Roy 29.10): the chunk worker (js/chunkworker.js, js/chunkpool.js), bundled on its own and carried in game.js as
//     a string (SO_CHUNK_WORKER) the game starts it from as a Blob (a page opened from file:// may not load a worker file)
const cw = path.join(OUT, 'chunkworker.tmp.js');
execFileSync(ESBUILD, [path.join(GAME, 'js', 'chunkworker.js'), '--bundle', '--format=iife', '--minify', '--log-level=error', `--outfile=${cw}`], { stdio: 'inherit' });
fs.writeFileSync(path.join(OUT, 'game.js'), `var SO_CHUNK_WORKER=${JSON.stringify(fs.readFileSync(cw, 'utf8'))};\n` + fs.readFileSync(path.join(OUT, 'game.js'), 'utf8'));
fs.rmSync(cw);

// 2. fonts: the latin + hebrew faces from the fonts.css the single-file build uses, inlined as data: URIs
const css = fs.readFileSync(path.join(FONTS, 'fonts.css'), 'utf8');
const faces = [];
for (const [, subset, block] of css.matchAll(/\/\* ([a-z-]+) \*\/\s*(@font-face \{.*?\})/gs)) {
  if (subset !== 'latin' && subset !== 'hebrew') continue;
  const url = /url\((https:\/\/[^)]+)\)/.exec(block)[1];
  const file = path.join(FONTS, url.split('/').pop());
  if (!fs.existsSync(file)) die(`font file missing: ${file} (run ~/dev/build_single.py once to download it)`);
  faces.push(block.replace(url, 'data:font/woff2;base64,' + fs.readFileSync(file).toString('base64')));
}
if (faces.length < 4) die('expected the latin + hebrew font faces');
fs.writeFileSync(path.join(OUT, 'fonts.css'), faces.join('\n') + '\n');

// 3. the stylesheet, with the online windows' sheets after it (the site links them from the module's own URL, which the
//    IIFE bundle has none of: js/online/inspect.js, social/index.js, craft/window.js skip the link there)
const sheets = ['style.css', 'js/online/social/social.css', 'js/online/craft/craft.css', 'js/online/trade.css', 'js/hudopts.css'];
fs.writeFileSync(path.join(OUT, 'style.css'), sheets.map((f) => fs.readFileSync(path.join(GAME, f), 'utf8')).join('\n'));

// 4. the page shell: the single-file build's <head>/<body>, with the three files linked instead of inlined
fs.writeFileSync(path.join(OUT, 'index.html'), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="theme-color" content="#141a33">
<title>The Serpent's Oath</title>
<link rel="stylesheet" href="fonts.css">
<link rel="stylesheet" href="style.css">
</head>
<body>
<canvas id="view"></canvas>
<div id="ui"></div>
<script src="game.js"></script>
</body>
</html>
`);

const round = Number((/BUILD_ROUND\s*=\s*(\d+)/.exec(fs.readFileSync(path.join(GAME, 'js', 'update.js'), 'utf8')) || [])[1]);
if (!round) die('BUILD_ROUND not found in js/update.js');
for (const f of fs.readdirSync(OUT)) console.log(`${f.padEnd(12)} ${fs.statSync(path.join(OUT, f)).size} bytes`);
console.log(`ROUND=${round}`);
