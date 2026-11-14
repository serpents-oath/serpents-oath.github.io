#!/usr/bin/env bash
# One command for a release's files: the game content (+ unsigned manifest) and the launcher packages.
#
#   launcher/build/make-release.sh OUT_DIR
#
# TAG is the GitHub release tag the files are for: v<BUILD_VERSION> from js/update.js when it is set (1.111126 ->
# v1.111126, the version players see; the manifest's game.version carries it to the launcher), else v<game round>
# (round 30 -> v30). The round stays the internal number. Set TAG=... only to override it. GitHub marks the newest
# published release "latest", whatever its number.
# Writes OUT_DIR/release-<tag>/ with exactly the files to attach to the DRAFT GitHub release <tag>:
#   SerpentsOath-Setup.exe               Windows x64 launcher setup (always): THE website's Windows download
#   SerpentsOath-Launcher.zip            Windows x64 launcher, portable ZIP of the same files (always; kept for players
#                                        who prefer no installer, and for the release workflow's launcher-key check)
#   SerpentsOath-Launcher-Mac.zip        macOS Apple silicon launcher (if RCODESIGN is available)
#   SerpentsOath-Launcher-Mac-Intel.zip  macOS Intel launcher (if RCODESIGN is available)
#   content-*.gz                         the game files, gzipped (what the launcher downloads)
#   game-manifest.json (+ .sig)          its launcher.assets lists the launcher packages above (size + SHA-256; added by
#                                        release.mjs finalize from the files in the folder), so launcher 1.4.0+ updates
#                                        itself in place from them ("Update launcher"); signed here with SIGN_KEY (default: the owner's private project storage,
#                                        /mnt/project-files/.keys/serpents-oath/private.pem); without that key it is
#                                        left UNSIGNED for the optional "Publish game release" workflow (GitHub secret)
# The launchers trust launcher/keys/release-public.pem. Without that file (no release key yet) the launchers are
# built with the development test key instead, named *-TESTKEY.zip and put in OUT_DIR/test-builds/ (never upload those).
# Needs makensis (NSIS 3) and 7z for the setup program (7-Zip 23 with its 7z.so: the NSIS reader; 7za cannot open the
# setup), and EXE_BUILD (default /mnt/project-files/medusa-game/exe-build: Electron zips in dl/, resedit, patch_exe.js).
# The release must carry HERCULES Anti-Cheat (hercules/): the build stops when its files are not all in the manifest.
# NO_SIGN=1: never sign here, whatever SIGN_KEY is: the manifest stays UNSIGNED and is only checked with a throwaway key
# (the branch below that the script takes when there is no key). The key file is then not even looked at.
# Env: GAME (game repo, default this checkout), ESBUILD, FONTS (as build-content.mjs), RCODESIGN, EXE_BUILD, DL, NO_SIGN.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LAUNCHER="$(cd "$HERE/.." && pwd)"
GAME="${GAME:-$(cd "$LAUNCHER/.." && pwd)}"
OUT="${1:?usage: make-release.sh OUT_DIR}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

echo "== game content from $GAME"
node "$HERE/build-content.mjs" --game "$GAME" --out "$TMP/content" ${ESBUILD:+--esbuild "$ESBUILD"} ${FONTS:+--fonts "$FONTS"} | tee "$TMP/content.log"
ROUND="$(sed -n 's/^ROUND=//p' "$TMP/content.log")"
VERSION="$(sed -n "s/^export const BUILD_VERSION = '\([^']*\)'.*/\1/p" "$GAME/js/update.js")"
TAG="${TAG:-v${VERSION:-$ROUND}}"
REL="$OUT/release-$TAG"
rm -rf "$REL"; mkdir -p "$REL"
LVER="$(node -p "require('$LAUNCHER/app/package.json').version")"
node "$LAUNCHER/tools/release.mjs" pack --content "$TMP/content" --out "$REL" --tag "$TAG" --round "$ROUND" ${VERSION:+--version "$VERSION"} \
  --platforms win32-x64,darwin-arm64,darwin-x64 --launcher-latest "$LVER" --launcher-min "${LAUNCHER_MIN:-1.0.0}"
# HERCULES Anti-Cheat must be in the release: hercules.json and every file it lists, with the same SHA-256, in the manifest
node - "$REL/game-manifest.json" "$TMP/content/hercules/hercules.json" <<'JS'
const fs = require('fs'); const [mf, hf] = process.argv.slice(2);
const m = JSON.parse(fs.readFileSync(mf, 'utf8')), h = JSON.parse(fs.readFileSync(hf, 'utf8'));
const by = new Map(m.files.map((f) => [f.path, f]));
const bad = h.files.filter((f) => { const x = by.get('hercules/' + f.path); return !x || x.sha256 !== f.sha256 || x.size !== f.size; }).map((f) => f.path);
if (!by.has('hercules/hercules.json') || bad.length) { console.error('HERCULES is not complete in the release manifest: ' + (bad.join(', ') || 'hercules.json')); process.exit(1); }
console.log(`HERCULES ${h.version} in the release: hercules.json + ${h.files.length} files`);
JS

if [ -f "${TRUST_PUBKEY:-$LAUNCHER/keys/release-public.pem}" ]; then
  LDIR="$REL"; SUFFIX=""; export TEST_KEY=
else
  echo "!! no release public key yet: building TEST-KEY launchers into $OUT/test-builds (do not upload them)"
  LDIR="$OUT/test-builds"; SUFFIX="-TESTKEY"; export TEST_KEY=1; mkdir -p "$LDIR"
fi
echo "== Windows launcher"
"$HERE/build-launcher-win.sh" "$LDIR/SerpentsOath-Launcher$SUFFIX.zip" "$LDIR/SerpentsOath-Setup$SUFFIX.exe"
if command -v "${RCODESIGN:-rcodesign}" >/dev/null 2>&1 || [ -x "${RCODESIGN:-}" ]; then
  echo "== macOS launchers"
  "$HERE/build-launcher-mac.sh" arm64 "$LDIR/SerpentsOath-Launcher-Mac$SUFFIX.zip"
  "$HERE/build-launcher-mac.sh" x64 "$LDIR/SerpentsOath-Launcher-Mac-Intel$SUFFIX.zip"
else
  echo "== macOS launchers skipped (no rcodesign)"
fi

SIGN_KEY="${SIGN_KEY:-/mnt/project-files/.keys/serpents-oath/private.pem}"
PUB="${TRUST_PUBKEY:-$LAUNCHER/keys/release-public.pem}"
if [ -z "$SUFFIX" ] && [ "${NO_SIGN:-}" != 1 ] && [ -f "$SIGN_KEY" ]; then
  # sign here with the release key (kept in the owner's private project storage, never in the repo or OUT_DIR):
  # the release folder is then complete, and the owner only attaches its files to release $TAG and publishes it
  echo "== signing game-manifest.json with $SIGN_KEY"
  node "$LAUNCHER/tools/release.mjs" finalize --dir "$REL" --key "$SIGN_KEY" --tag "$TAG" >/dev/null
  node "$LAUNCHER/tools/release.mjs" verify --dir "$REL" --pub "$PUB"
  for z in "$REL"/SerpentsOath-Launcher*.zip; do node "$LAUNCHER/tools/release.mjs" launcher-key --zip "$z" --pub "$PUB"; done
else
  # no release key here: sign a COPY with a throwaway key and verify every asset, exactly as the workflow will
  mkdir -p "$TMP/check"; cp "$REL"/content-*.gz "$REL/game-manifest.json" "$TMP/check/"
  node "$LAUNCHER/tools/release.mjs" keygen --out "$TMP/k" >/dev/null
  node "$LAUNCHER/tools/release.mjs" finalize --dir "$TMP/check" --key "$TMP/k/private.pem" >/dev/null
  node "$LAUNCHER/tools/release.mjs" verify --dir "$TMP/check" --pub "$TMP/k/public.pem"
  echo "!! game-manifest.json is UNSIGNED: sign it (workflow, or SIGN_KEY=...) before publishing"
fi
echo
echo "Release files for $TAG in $REL:"; ls -l "$REL"
