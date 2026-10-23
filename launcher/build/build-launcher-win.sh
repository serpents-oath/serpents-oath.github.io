#!/usr/bin/env bash
# Build the Windows x64 launcher ZIP: "The Serpent's Oath" folder with "The Serpent's Oath.exe" (Electron) and the
# launcher app in resources/app. No installer, no admin rights; the launcher installs and updates the game itself.
#
#   launcher/build/build-launcher-win.sh OUT.zip
#
# Env:
#   TRUST_PUBKEY  the release public key (PEM) the launcher trusts for game-manifest signatures.
#                 Default: launcher/keys/release-public.pem. Without it the build stops, unless
#   TEST_KEY=1    is set: then the dev trust.json (a throwaway test key) is used and the ZIP name must contain TESTKEY.
#   ELECTRON_VERSION (default 43.7.11, as the game ZIP), DL (download cache, default the exe-build dl/ folder),
#   EXE_BUILD (the existing exe-build folder: resedit tools, patch_exe.js), STAGE_DIR (staging, default a temp dir)
# Needs: node, unzip, zip, curl (only if Electron is not cached yet).
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LAUNCHER="$(cd "$HERE/.." && pwd)"
APP="$LAUNCHER/app"
OUT="${1:?usage: build-launcher-win.sh OUT.zip}"
EXE_BUILD="${EXE_BUILD:-/mnt/project-files/medusa-game/exe-build}"
DL="${DL:-$EXE_BUILD/dl}"
ELECTRON_VERSION="${ELECTRON_VERSION:-43.7.11}"
NAME="The Serpent's Oath"
VERSION="$(node -p "require('$APP/package.json').version")"
ZIP="$DL/electron-v$ELECTRON_VERSION-win32-x64.zip"
say() { printf '\n== %s\n' "$*"; }

# 0. the key the launcher will trust (public key only; the private key lives in the GitHub secret)
TRUST_PUBKEY="${TRUST_PUBKEY:-$LAUNCHER/keys/release-public.pem}"
if [ -f "$TRUST_PUBKEY" ]; then
  KEYSRC="release"; PUB="$(cat "$TRUST_PUBKEY")"
elif [ "${TEST_KEY:-}" = 1 ] && [ -f "$APP/trust.json" ]; then
  KEYSRC="TEST"; PUB="$(node -p "require('$APP/trust.json').manifestPublicKey")"
  case "$(basename "$OUT")" in *TESTKEY*) ;; *) echo "a TEST_KEY build must have TESTKEY in its file name" >&2; exit 1;; esac
else
  echo "no release public key at $TRUST_PUBKEY (see docs/launcher-architecture.md, 'Signing key'); set TEST_KEY=1 for a test build" >&2; exit 1
fi
node -e 'const k=require("crypto").createPublicKey(process.argv[1]); if(k.asymmetricKeyType!=="ed25519") process.exit(1)' -- "$PUB" || { echo "trust key is not an Ed25519 public key" >&2; exit 1; }

# 1. Electron runtime, downloaded once and checked against the official SHASUMS256.txt
if [ ! -f "$ZIP" ]; then
  say "downloading Electron $ELECTRON_VERSION win32-x64"
  mkdir -p "$DL"; base="https://github.com/electron/electron/releases/download/v$ELECTRON_VERSION"
  [ -f "$DL/SHASUMS256-$ELECTRON_VERSION.txt" ] || curl -fsSL -o "$DL/SHASUMS256-$ELECTRON_VERSION.txt" "$base/SHASUMS256.txt"
  curl -fsSL -o "$ZIP.part" "$base/electron-v$ELECTRON_VERSION-win32-x64.zip"; mv "$ZIP.part" "$ZIP"
fi
want="$(grep " \*electron-v$ELECTRON_VERSION-win32-x64.zip\$" "$DL/SHASUMS256-$ELECTRON_VERSION.txt" | cut -d' ' -f1)"
have="$(sha256sum "$ZIP" | cut -d' ' -f1)"
[ -n "$want" ] && [ "$want" = "$have" ] || { echo "Electron zip checksum mismatch" >&2; exit 1; }
echo "Electron $ELECTRON_VERSION verified ($have)"
[ -d "$EXE_BUILD/tools/node_modules/resedit" ] || { echo "resedit missing in $EXE_BUILD/tools (run build_zip.sh once)" >&2; exit 1; }

# 2. stage
BUILD="${STAGE_DIR:-$(mktemp -d)}"; STAGE="$BUILD/$NAME"
rm -rf "$STAGE"; mkdir -p "$STAGE"
say "staging launcher $VERSION ($KEYSRC key)"
unzip -q "$ZIP" -d "$STAGE"
rm -f "$STAGE/resources/default_app.asar"
find "$STAGE/locales" -name '*.pak' ! -name 'en-US.pak' ! -name 'en-GB.pak' ! -name 'he.pak' -delete
EXE="$STAGE/$NAME.exe"; mv "$STAGE/electron.exe" "$EXE"
RA="$STAGE/resources/app"; mkdir -p "$RA"
cp "$APP/main.js" "$APP/preload.js" "$APP/game-preload.js" "$APP/package.json" "$APP/icon.ico" "$APP/icon.png" "$RA/"
cp -r "$APP/lib" "$APP/ui" "$RA/"
node -e 'require("fs").writeFileSync(process.argv[2], JSON.stringify({ manifestPublicKey: process.argv[1], keySource: process.argv[3] }, null, 1) + "\n")' -- "$PUB" "$RA/trust.json" "$KEYSRC"
for f in "$RA"/*.js "$RA"/lib/*.js "$RA"/ui/*.js; do node --check "$f"; done
{ printf '\xEF\xBB\xBF'; printf '%s\r\n' \
  "The Serpent's Oath - launcher $VERSION" '' \
  "Double-click \"$NAME.exe\". The launcher installs the game, keeps it up to date and starts it." \
  'If Windows SmartScreen says "Windows protected your PC": click "More info", then "Run anyway".' \
  'Saves are kept in %APPDATA%\SerpentsOath, so they carry over from the old ZIP version.' '' \
  "לחיצה כפולה על \"$NAME.exe\". המשגר מתקין את המשחק, מעדכן אותו ומפעיל אותו." \
  'אם מופיעה ההודעה "Windows protected your PC": לוחצים "More info" ואז "Run anyway".' \
  'השמירות נשמרות ב-%APPDATA%\SerpentsOath, כך שההתקדמות מהגרסה הקודמת נשמרת.'; } > "$STAGE/README.txt"

# 3. exe icon + version info (pure JS, the exe-build tool)
node "$EXE_BUILD/src/patch_exe.js" "$EXE_BUILD/tools/node_modules" "$EXE" "$APP/icon.ico" "$VERSION.0"

# 4. zip (one top folder) and checks
say "zipping"
TMP_OUT="$BUILD/launcher.zip"; rm -f "$TMP_OUT"
(cd "$BUILD" && zip -q -r -9 -X "$TMP_OUT" "$NAME")
mkdir -p "$(dirname "$OUT")"; cp "$TMP_OUT" "$OUT"
listing="$(unzip -Z1 "$OUT")"
for f in "$NAME.exe" README.txt resources/app/main.js resources/app/preload.js resources/app/game-preload.js resources/app/trust.json \
         resources/app/lib/install.js resources/app/ui/index.html resources/app/ui/fonts/rubik-hebrew.woff2 resources.pak icudtl.dat ffmpeg.dll v8_context_snapshot.bin locales/he.pak; do
  grep -qxF "$NAME/$f" <<<"$listing" || { echo "MISSING in zip: $f" >&2; exit 1; }
done
[ "$(cut -d/ -f1 <<<"$listing" | sort -u)" = "$NAME" ] || { echo "zip must hold exactly one top folder" >&2; exit 1; }
if grep -q 'PRIVATE KEY' <(unzip -p "$OUT" "$NAME/resources/app/*" 2>/dev/null); then echo "a private key ended up in the zip" >&2; exit 1; fi
unzip -tq "$OUT"
[ -z "${STAGE_DIR:-}" ] && rm -rf "$BUILD"
echo "Done: $OUT ($(du -h "$OUT" | cut -f1)), launcher $VERSION, Electron $ELECTRON_VERSION, key: $KEYSRC"
