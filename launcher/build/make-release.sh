#!/usr/bin/env bash
# One command for a release's files: the game content (+ unsigned manifest) and the launcher packages.
#
#   [TAG=v36] launcher/build/make-release.sh OUT_DIR
#
# TAG is the GitHub release tag the files are for (default v<game round>). Release tags and game rounds are numbered
# separately (the site's v35 release holds round 29), so pass the next unused tag. The workflow re-stamps the manifest
# with the draft's real tag anyway, so a different tag on the draft is harmless.
# Writes OUT_DIR/release-<tag>/ with exactly the files to attach to the DRAFT GitHub release <tag>:
#   SerpentsOath-Launcher.zip            Windows x64 launcher (always)
#   SerpentsOath-Launcher-Mac.zip        macOS Apple silicon launcher (if RCODESIGN is available)
#   SerpentsOath-Launcher-Mac-Intel.zip  macOS Intel launcher (if RCODESIGN is available)
#   content-*.gz                         the game files, gzipped (what the launcher downloads)
#   game-manifest.json                   UNSIGNED; the "Publish game release" workflow recomputes it from the uploaded
#                                        files and signs it with the GitHub secret, then publishes the release
# The launchers trust launcher/keys/release-public.pem. Without that file (no release key yet) the launchers are
# built with the development test key instead, named *-TESTKEY.zip and put in OUT_DIR/test-builds/ (never upload those).
# Env: GAME (game repo, default this checkout), ESBUILD, FONTS (as build-content.mjs), RCODESIGN, EXE_BUILD, DL.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LAUNCHER="$(cd "$HERE/.." && pwd)"
GAME="${GAME:-$(cd "$LAUNCHER/.." && pwd)}"
OUT="${1:?usage: make-release.sh OUT_DIR}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

echo "== game content from $GAME"
node "$HERE/build-content.mjs" --game "$GAME" --out "$TMP/content" ${ESBUILD:+--esbuild "$ESBUILD"} ${FONTS:+--fonts "$FONTS"} | tee "$TMP/content.log"
ROUND="$(sed -n 's/^ROUND=//p' "$TMP/content.log")"
TAG="${TAG:-v$ROUND}"
REL="$OUT/release-$TAG"
rm -rf "$REL"; mkdir -p "$REL"
LVER="$(node -p "require('$LAUNCHER/app/package.json').version")"
node "$LAUNCHER/tools/release.mjs" pack --content "$TMP/content" --out "$REL" --tag "$TAG" --round "$ROUND" \
  --platforms win32-x64,darwin-arm64,darwin-x64 --launcher-latest "$LVER" --launcher-min "${LAUNCHER_MIN:-1.0.0}"

if [ -f "${TRUST_PUBKEY:-$LAUNCHER/keys/release-public.pem}" ]; then
  LDIR="$REL"; SUFFIX=""; export TEST_KEY=
else
  echo "!! no release public key yet: building TEST-KEY launchers into $OUT/test-builds (do not upload them)"
  LDIR="$OUT/test-builds"; SUFFIX="-TESTKEY"; export TEST_KEY=1; mkdir -p "$LDIR"
fi
echo "== Windows launcher"
"$HERE/build-launcher-win.sh" "$LDIR/SerpentsOath-Launcher$SUFFIX.zip"
if command -v "${RCODESIGN:-rcodesign}" >/dev/null 2>&1 || [ -x "${RCODESIGN:-}" ]; then
  echo "== macOS launchers"
  "$HERE/build-launcher-mac.sh" arm64 "$LDIR/SerpentsOath-Launcher-Mac$SUFFIX.zip"
  "$HERE/build-launcher-mac.sh" x64 "$LDIR/SerpentsOath-Launcher-Mac-Intel$SUFFIX.zip"
else
  echo "== macOS launchers skipped (no rcodesign)"
fi

# sanity check: sign a COPY with a throwaway key and verify every asset, exactly as the workflow will
mkdir -p "$TMP/check"; cp "$REL"/content-*.gz "$REL/game-manifest.json" "$TMP/check/"
node "$LAUNCHER/tools/release.mjs" keygen --out "$TMP/k" >/dev/null
node "$LAUNCHER/tools/release.mjs" finalize --dir "$TMP/check" --key "$TMP/k/private.pem" >/dev/null
node "$LAUNCHER/tools/release.mjs" verify --dir "$TMP/check" --pub "$TMP/k/public.pem"
echo
echo "Release files for $TAG in $REL:"; ls -l "$REL"
