#!/usr/bin/env node
// Build the game content the launcher installs: the same game as the single-file build (~/dev/build_single.py:
// esbuild IIFE bundle + style.css + the latin/hebrew font faces inlined), but as separate files so an update only
// downloads what changed:
//   index.html  the page shell (tiny)            fonts.css  @font-face rules with the fonts inlined (rarely changes)
//   style.css   the game's stylesheet            game.js    the bundled game code (changes most rounds)
// Classic <script src> and <link rel=stylesheet> load fine from file:// (the launcher opens index.html from disk);
// fonts stay inlined because Chromium refuses @font-face files over file://.
// Plus the HERCULES Anti-Cheat package (the game repo's hercules/: hercules.json, the runtime, the badge renditions) as
// hercules/*: the release manifest signs every one of its files, the launcher installs them in their own phase
// (lib/hercules.js), and the page loads hercules/hercules-runtime.js before game.js. The build stops if hercules.json
// does not match its files (hercules/tools/package.mjs --check).
// Plus the combat sound pack audio/combat/pack.js (js/combatsfx.js), copied as it is; audio/ is not in git, so the
// game folder must have it (the build stops otherwise).
//
//   node build-content.mjs --game /path/to/game --out DIR [--esbuild PATH] [--fonts DIR]
// --fonts DIR holds fonts.css as Google Fonts serves it (css2?family=Pixelify+Sans:wght@400..700&family=Rubik:wght@500;
// 600;700&family=Silkscreen:wght@400;700&display=swap, Chrome user agent: /* subset */ comments, gstatic woff2 URLs) and
// each latin/hebrew woff2 file under its URL's basename.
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

// 3b. HERCULES Anti-Cheat: its package, exactly the files hercules.json lists (+ hercules.json); checked first
const HPKG = path.join(GAME, 'hercules');
try { execFileSync(process.execPath, [path.join(HPKG, 'tools', 'package.mjs'), '--check'], { stdio: 'inherit' }); } catch { die('the HERCULES package (hercules/hercules.json) is out of date: run node hercules/tools/package.mjs'); }
const hpkg = JSON.parse(fs.readFileSync(path.join(HPKG, 'hercules.json'), 'utf8'));
fs.mkdirSync(path.join(OUT, 'hercules'));
for (const f of ['hercules.json', ...hpkg.files.map((x) => x.path)]) fs.copyFileSync(path.join(HPKG, f), path.join(OUT, 'hercules', f));

// 3c. combat sound pack (js/combatsfx.js loads PACK_BASE + "pack.js" = audio/combat/pack.js): shipped as the file is.
//     audio/ is not in git (.git/info/exclude), so the build stops when it is missing instead of shipping a silent game.
const PACK = path.join(GAME, 'audio', 'combat', 'pack.js');
if (!fs.existsSync(PACK)) die(`combat sound pack missing: ${PACK} (audio/ is not in git: copy audio/combat/ into the game folder)`);
fs.mkdirSync(path.join(OUT, 'audio', 'combat'), { recursive: true });
fs.copyFileSync(PACK, path.join(OUT, 'audio', 'combat', 'pack.js'));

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
<script src="hercules/hercules-runtime.js"></script>
<script src="game.js"></script>
</body>
</html>
`);

const round = Number((/BUILD_ROUND\s*=\s*(\d+)/.exec(fs.readFileSync(path.join(GAME, 'js', 'update.js'), 'utf8')) || [])[1]);
if (!round) die('BUILD_ROUND not found in js/update.js');
for (const f of fs.readdirSync(OUT)) if (fs.statSync(path.join(OUT, f)).isFile()) console.log(`${f.padEnd(12)} ${fs.statSync(path.join(OUT, f)).size} bytes`);
for (const f of fs.readdirSync(path.join(OUT, 'hercules'))) console.log(`hercules/${f.padEnd(22)} ${fs.statSync(path.join(OUT, 'hercules', f)).size} bytes`);
console.log(`audio/combat/pack.js ${fs.statSync(path.join(OUT, 'audio', 'combat', 'pack.js')).size} bytes`);
console.log(`HERCULES=${hpkg.version}`);
console.log(`ROUND=${round}`);
