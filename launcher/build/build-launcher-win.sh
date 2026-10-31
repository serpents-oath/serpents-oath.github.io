#!/usr/bin/env bash
# Build the Windows x64 launcher: "The Serpent's Oath" folder with "The Serpent's Oath.exe" (Electron) and the
# launcher app in resources/app, as a portable ZIP and (optionally) as a per-user setup program from the same files.
# No admin rights either way; the launcher installs and updates the game itself.
#
#   launcher/build/build-launcher-win.sh OUT.zip [SETUP.exe]
#
# SETUP.exe (the website's Windows download) is built with NSIS from installer/launcher-setup.nsi: it installs the
# launcher into %LOCALAPPDATA%\Programs\The Serpent's Oath Launcher with shortcuts, an uninstaller and "Launch now".
#
# Env:
#   TRUST_PUBKEY  the release public key (PEM) the launcher trusts for game-manifest signatures.
#                 Default: launcher/keys/release-public.pem. Without it the build stops, unless
#   TEST_KEY=1    is set: then the dev trust.json (a throwaway test key) is used and the ZIP name must contain TESTKEY.
#   ELECTRON_VERSION (default 43.7.11, as the game ZIP), DL (download cache, default the exe-build dl/ folder),
#   EXE_BUILD (the existing exe-build folder: resedit tools, patch_exe.js), STAGE_DIR (staging, default a temp dir)
# Needs: node, unzip, zip, curl (only if Electron is not cached yet); for SETUP.exe also makensis (NSIS 3) and 7z.
set -euo pipefail
if [ -n "${2:-}" ]; then
  command -v makensis >/dev/null || { echo "makensis (NSIS 3) is needed for the setup program" >&2; exit 1; }
  command -v 7z >/dev/null || { echo "7z is needed to check the setup program" >&2; exit 1; }
fi
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LAUNCHER="$(cd "$HERE/.." && pwd)"
APP="$LAUNCHER/app"
OUT="${1:?usage: build-launcher-win.sh OUT.zip [SETUP.exe]}"
SETUP="${2:-}"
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
# hardening (harden.mjs): the app as resources/app.asar (per-file SHA-256), its header hash embedded in the exe (below), and
# the fuses: no run-as-Node, no NODE_OPTIONS, no --inspect, only app.asar, asar integrity checked. resources/app/ keeps only
# a copy of trust.json for the release workflow's launcher-key check (release.mjs); the launcher never reads that copy.
ASAR_HASH="$(node "$HERE/harden.mjs" asar "$RA" "$STAGE/resources/app.asar")"
cp "$RA/trust.json" "$BUILD/trust.json"; rm -rf "$RA"; mkdir -p "$RA"; cp "$BUILD/trust.json" "$RA/trust.json"
{ printf '\xEF\xBB\xBF'; printf '%s\r\n' \
  "The Serpent's Oath - launcher $VERSION" '' \
  "Double-click \"$NAME.exe\". In the launcher, press DOWNLOAD to get the game; it keeps it up to date and starts it." \
  'If Windows SmartScreen says "Windows protected your PC": click "More info", then "Run anyway".' \
  'Saves are kept in %APPDATA%\SerpentsOath, so they carry over from the old ZIP version.' '' \
  "לחיצה כפולה על \"$NAME.exe\". במשגר לוחצים על הורדה כדי לקבל את המשחק; הוא מעדכן אותו ומפעיל אותו." \
  'אם מופיעה ההודעה "Windows protected your PC": לוחצים "More info" ואז "Run anyway".' \
  'השמירות נשמרות ב-%APPDATA%\SerpentsOath, כך שההתקדמות מהגרסה הקודמת נשמרת.'; } > "$STAGE/README.txt"

# 3. exe icon + version info (pure JS, the exe-build tool)
node "$EXE_BUILD/src/patch_exe.js" "$EXE_BUILD/tools/node_modules" "$EXE" "$APP/icon.ico" "$VERSION.0"
node "$HERE/harden.mjs" win-integrity "$EXE" "$EXE_BUILD/tools/node_modules" "$ASAR_HASH"
node "$HERE/harden.mjs" fuses "$EXE"

# 4. zip (one top folder) and checks
say "zipping"
TMP_OUT="$BUILD/launcher.zip"; rm -f "$TMP_OUT"
(cd "$BUILD" && zip -q -r -9 -X "$TMP_OUT" "$NAME")
mkdir -p "$(dirname "$OUT")"; cp "$TMP_OUT" "$OUT"
# (the app's own files are inside resources/app.asar: listed as resources/app/<path> for the checks below)
listing="$(unzip -Z1 "$OUT"; node "$HERE/harden.mjs" list "$STAGE/resources/app.asar" | sed "s|^|$NAME/resources/app/|")"
node "$HERE/harden.mjs" check-asar "$STAGE/resources/app.asar"
node "$HERE/harden.mjs" read-fuses "$EXE" | grep -q 'RunAsNode=off EnableCookieEncryption=off EnableNodeOptionsEnvironmentVariable=off EnableNodeCliInspectArguments=off EnableEmbeddedAsarIntegrityValidation=on OnlyLoadAppFromAsar=on' || { echo "fuses not set in the exe" >&2; exit 1; }
cmp -s <(unzip -p "$OUT" "$NAME/resources/app/trust.json") <(node "$HERE/harden.mjs" cat "$STAGE/resources/app.asar" trust.json) || { echo "resources/app/trust.json differs from the one in app.asar" >&2; exit 1; }
for f in resources/app.asar resources/app/ui/splash.html resources/app/ui/splash.js resources/app/lib/hercules.js resources/app/lib/launch.js resources/app/lib/splash.js \
         resources/app/ui/assets/hercules/hercules-logo.png resources/app/ui/assets/hercules/hercules-logo-2x.png resources/app/ui/assets/hercules/hercules-badge.png resources/app/ui/assets/hercules/hercules-badge-2x.png; do
  grep -qxF "$NAME/$f" <<<"$listing" || { echo "MISSING in zip: $f" >&2; exit 1; }
done
for f in "$NAME.exe" README.txt resources/app/main.js resources/app/preload.js resources/app/game-preload.js resources/app/trust.json \
         resources/app/lib/install.js resources/app/ui/index.html resources/app/ui/fonts/rubik-hebrew.woff2 resources.pak icudtl.dat ffmpeg.dll v8_context_snapshot.bin locales/he.pak; do
  grep -qxF "$NAME/$f" <<<"$listing" || { echo "MISSING in zip: $f" >&2; exit 1; }
done
# the account page's cinematic (ui/assets/val-cinematic.*): the poster always, the clips whenever the app has them
for f in "$APP"/ui/assets/val-cinematic.jpg "$APP"/ui/assets/val-cinematic.webm "$APP"/ui/assets/val-cinematic.mp4; do
  if [ -f "$f" ]; then grep -qxF "$NAME/resources/app/ui/assets/$(basename "$f")" <<<"$listing" || { echo "MISSING in zip: ui/assets/$(basename "$f")" >&2; exit 1; }
  elif [ "${f##*.}" = jpg ]; then echo "MISSING: $f (the cinematic's poster)" >&2; exit 1
  else echo "!! no $(basename "$f") yet: the account page shows the cinematic's poster only" >&2; fi
done
[ "$(cut -d/ -f1 <<<"$listing" | sort -u)" = "$NAME" ] || { echo "zip must hold exactly one top folder" >&2; exit 1; }
if grep -q 'PRIVATE KEY' <(unzip -p "$OUT" "$NAME/resources/app/*" "$NAME/resources/app.asar" 2>/dev/null); then echo "a private key ended up in the zip" >&2; exit 1; fi
unzip -tq "$OUT"
echo "Done: $OUT ($(du -h "$OUT" | cut -f1)), launcher $VERSION, Electron $ELECTRON_VERSION, key: $KEYSRC"

# 5. the setup program, from exactly the staged folder the ZIP holds
if [ -n "$SETUP" ]; then
  say "setup program"
  UNLIST="$BUILD/uninstall-list.nsh"
  # every installed file, then every folder deepest first (removed only if empty), as NSIS commands
  (cd "$STAGE" && { find . -type f | sed 's|^\./||' | sort | while IFS= read -r f; do
       printf 'Delete "$INSTDIR\\%s"\n' "$(printf '%s' "$f" | sed 's|/|\\|g; s|\$|$$|g')"; done
     find . -mindepth 1 -type d | sed 's|^\./||' | awk -F/ '{ print NF "\t" $0 }' | sort -rn | cut -f2- | while IFS= read -r d; do
       printf 'RMDir "$INSTDIR\\%s"\n' "$(printf '%s' "$d" | sed 's|/|\\|g; s|\$|$$|g')"; done; }) > "$UNLIST"
  BMP=()
  [ -f "$EXE_BUILD/assets/welcome.bmp" ] && BMP+=("-DWELCOMEBMP=$EXE_BUILD/assets/welcome.bmp")
  [ -f "$EXE_BUILD/assets/header.bmp" ] && BMP+=("-DHEADERBMP=$EXE_BUILD/assets/header.bmp")
  TMP_SETUP="$BUILD/SerpentsOath-Setup.exe"; rm -f "$TMP_SETUP"
  makensis -V2 -INPUTCHARSET UTF8 -DVERSION="$VERSION.0" -DSTAGE="$STAGE" -DICON="$APP/icon.ico" \
    -DOUTFILE="$TMP_SETUP" -DUNINSTLIST="$UNLIST" "${BMP[@]}" "$HERE/installer/launcher-setup.nsi"
  # checks: the payload holds the same files as the ZIP, byte for byte for the launcher app, and the same trust key
  CHK="$BUILD/setup-check"; rm -rf "$CHK"; mkdir -p "$CHK"
  7z x -y -bd -o"$CHK" "$TMP_SETUP" >/dev/null
  [ -f "$CHK/$NAME.exe" ] && [ -f "$CHK/Uninstall.exe" ] || { echo "setup payload: launcher exe or uninstaller missing" >&2; exit 1; }
  want_list="$(cd "$STAGE" && find . -type f | sort)"
  have_list="$(cd "$CHK" && find . -type f ! -name Uninstall.exe ! -path './$PLUGINSDIR/*' | sort)"
  [ "$want_list" = "$have_list" ] || { echo "setup payload differs from the ZIP's files:" >&2; diff <(echo "$want_list") <(echo "$have_list") >&2 || true; exit 1; }
  (cd "$STAGE" && find . -type f -print0 | xargs -0 sha256sum) > "$BUILD/stage.sha"
  (cd "$CHK" && sha256sum -c --quiet "$BUILD/stage.sha") || { echo "setup payload bytes differ from the ZIP's" >&2; exit 1; }
  if grep -rq 'PRIVATE KEY' "$CHK/resources/app" "$CHK/resources/app.asar"; then echo "a private key ended up in the setup" >&2; exit 1; fi
  mkdir -p "$(dirname "$SETUP")"; cp "$TMP_SETUP" "$SETUP"
  echo "Done: $SETUP ($(du -h "$SETUP" | cut -f1)), $(wc -l < "$UNLIST") uninstall entries, payload = ZIP files"
fi
[ -z "${STAGE_DIR:-}" ] && rm -rf "$BUILD"
true
