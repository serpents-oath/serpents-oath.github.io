#!/usr/bin/env bash
# Build a macOS launcher ZIP ("The Serpent's Oath.app", Electron) for one CPU type. NOT notarized and NOT signed with
# an Apple Developer ID (that needs a paid Apple account): the app is ad-hoc signed (rcodesign), so the first open
# needs the Gatekeeper step (System Settings > Privacy & Security > Open Anyway). Built on Linux; not run on a Mac here.
#
#   launcher/build/build-launcher-mac.sh arm64|x64 OUT.zip
#
# Env: TRUST_PUBKEY / TEST_KEY (as build-launcher-win.sh), ELECTRON_VERSION, DL, RCODESIGN (path to rcodesign, the
#      apple-codesign tool; https://github.com/indygreg/apple-platform-rs), STAGE_DIR
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LAUNCHER="$(cd "$HERE/.." && pwd)"; APP="$LAUNCHER/app"
ARCH="${1:?usage: build-launcher-mac.sh arm64|x64 OUT.zip}"; OUT="${2:?OUT.zip}"
case "$ARCH" in arm64|x64) ;; *) echo "arch must be arm64 or x64" >&2; exit 1;; esac
DL="${DL:-/mnt/project-files/medusa-game/exe-build/dl}"
ELECTRON_VERSION="${ELECTRON_VERSION:-43.7.11}"
RCODESIGN="${RCODESIGN:-rcodesign}"
NAME="The Serpent's Oath"
VERSION="$(node -p "require('$APP/package.json').version")"
ZIP="$DL/electron-v$ELECTRON_VERSION-darwin-$ARCH.zip"

TRUST_PUBKEY="${TRUST_PUBKEY:-$LAUNCHER/keys/release-public.pem}"
if [ -f "$TRUST_PUBKEY" ]; then KEYSRC="release"; PUB="$(cat "$TRUST_PUBKEY")"
elif [ "${TEST_KEY:-}" = 1 ] && [ -f "$APP/trust.json" ]; then
  KEYSRC="TEST"; PUB="$(node -p "require('$APP/trust.json').manifestPublicKey")"
  case "$(basename "$OUT")" in *TESTKEY*) ;; *) echo "a TEST_KEY build must have TESTKEY in its file name" >&2; exit 1;; esac
else echo "no release public key at $TRUST_PUBKEY; set TEST_KEY=1 for a test build" >&2; exit 1; fi
command -v "$RCODESIGN" >/dev/null || [ -x "$RCODESIGN" ] || { echo "rcodesign not found (set RCODESIGN)" >&2; exit 1; }

if [ ! -f "$ZIP" ]; then
  mkdir -p "$DL"; base="https://github.com/electron/electron/releases/download/v$ELECTRON_VERSION"
  [ -f "$DL/SHASUMS256-$ELECTRON_VERSION.txt" ] || curl -fsSL -o "$DL/SHASUMS256-$ELECTRON_VERSION.txt" "$base/SHASUMS256.txt"
  curl -fsSL -o "$ZIP.part" "$base/electron-v$ELECTRON_VERSION-darwin-$ARCH.zip"; mv "$ZIP.part" "$ZIP"
fi
want="$(grep " \*electron-v$ELECTRON_VERSION-darwin-$ARCH.zip\$" "$DL/SHASUMS256-$ELECTRON_VERSION.txt" | cut -d' ' -f1)"
[ -n "$want" ] && [ "$want" = "$(sha256sum "$ZIP" | cut -d' ' -f1)" ] || { echo "Electron zip checksum mismatch" >&2; exit 1; }

BUILD="${STAGE_DIR:-$(mktemp -d)}"; rm -rf "$BUILD/x"; mkdir -p "$BUILD/x"
unzip -q "$ZIP" -d "$BUILD/x"
BUNDLE="$BUILD/x/$NAME.app"; mv "$BUILD/x/Electron.app" "$BUNDLE"
R="$BUNDLE/Contents/Resources"
rm -f "$R/default_app.asar"
# Chromium UI languages: keep English and Hebrew
find "$R" "$BUNDLE/Contents/Frameworks/Electron Framework.framework/Versions/A/Resources" -maxdepth 1 -name '*.lproj' ! -name 'en.lproj' ! -name 'en_GB.lproj' ! -name 'he.lproj' -exec rm -rf {} + 2>/dev/null || true
mkdir -p "$R/app"
cp "$APP/main.js" "$APP/preload.js" "$APP/game-preload.js" "$APP/package.json" "$APP/icon.png" "$R/app/"
cp -r "$APP/lib" "$APP/ui" "$R/app/"
node -e 'require("fs").writeFileSync(process.argv[2], JSON.stringify({ manifestPublicKey: process.argv[1], keySource: process.argv[3] }, null, 1) + "\n")' -- "$PUB" "$R/app/trust.json" "$KEYSRC"
for f in "$R"/app/*.js "$R"/app/lib/*.js "$R"/app/ui/*.js; do node --check "$f"; done
# hardening (harden.mjs, as build-launcher-win.sh): Resources/app.asar, its hash in Info.plist (ElectronAsarIntegrity,
# below), the fuses in the Electron framework; Resources/app/ keeps only a copy of trust.json (the release check's)
ASAR_HASH="$(node "$HERE/harden.mjs" asar "$R/app" "$R/app.asar")"
cp "$R/app/trust.json" "$BUILD/trust.json"; rm -rf "$R/app"; mkdir -p "$R/app"; cp "$BUILD/trust.json" "$R/app/trust.json"
FW="$BUNDLE/Contents/Frameworks/Electron Framework.framework/Versions/A/Electron Framework"
[ -f "$FW" ] || { echo "Electron Framework binary not found" >&2; exit 1; }
node "$HERE/harden.mjs" fuses "$FW"
node "$HERE/make-icns.mjs" "$R/electron.icns" "$APP/ui/assets/icon-128.png" "$APP/ui/assets/icon-256.png"
# Info.plist: name, id, version (the executable keeps its name, "Electron", as the helper apps expect)
node - "$BUNDLE/Contents/Info.plist" "$NAME" "$VERSION" <<'JS'
const fs = require('fs'); const [p, name, ver] = process.argv.slice(2);
let s = fs.readFileSync(p, 'utf8');
const set = (k, v) => { const re = new RegExp(`(<key>${k}</key>\\s*<string>)[^<]*(</string>)`); if (!re.test(s)) throw new Error('no ' + k); s = s.replace(re, `$1${v}$2`); };
const esc = (x) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/'/g, '&apos;');
set('CFBundleDisplayName', esc(name)); set('CFBundleName', esc(name)); set('CFBundleIdentifier', 'io.github.serpents-oath.launcher');
set('CFBundleShortVersionString', ver); set('CFBundleVersion', ver);
fs.writeFileSync(p, s);
JS
node "$HERE/harden.mjs" mac-integrity "$BUNDLE/Contents/Info.plist" "$ASAR_HASH"
# Electron's helper apps leave out CFBundleExecutable (macOS falls back to the bundle name). Name it, so the signer treats
# the helper's binary as the bundle's main executable and binds its Info.plist and resources to the signature.
for h in "$BUNDLE"/Contents/Frameworks/*.app; do
  hn="$(basename "$h" .app)"; [ -f "$h/Contents/MacOS/$hn" ] || { echo "helper executable missing: $h" >&2; exit 1; }
  node - "$h/Contents/Info.plist" "$hn" <<'JS'
const fs = require('fs'); const [p, exe] = process.argv.slice(2);
let s = fs.readFileSync(p, 'utf8');
if (!/<key>CFBundleExecutable<\/key>/.test(s)) {
  const esc = exe.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  s = s.replace(/<dict>/, `<dict>\n\t<key>CFBundleExecutable</key>\n\t<string>${esc}</string>`);
  fs.writeFileSync(p, s);
}
JS
done
# ad-hoc signature over the whole bundle (helpers and frameworks included), as electron-builder does without an identity
"$RCODESIGN" sign "$BUNDLE" >/dev/null
"$RCODESIGN" verify "$BUNDLE/Contents/MacOS/Electron" >/dev/null 2>&1 && echo "signature verifies (rcodesign)" || echo "note: rcodesign verify reported issues (ad-hoc bundles are only partly checkable off a Mac)"
{ printf '%s\n' \
  "The Serpent's Oath - launcher $VERSION for Mac ($ARCH)" '' \
  "1. Drag \"$NAME.app\" to Applications (or anywhere)." \
  '2. Double-click it. The first time macOS says it cannot verify the app (it is not notarized by Apple):' \
  '   click Done, open System Settings > Privacy & Security, scroll down and click "Open Anyway", then confirm.' \
  '   (On older macOS: right-click the app, choose Open, then Open.)' \
  '3. In the launcher, press DOWNLOAD to get the game; it keeps it up to date and starts it.' '' \
  'המשגר של The Serpent'"'"'s Oath ל-Mac. בפתיחה הראשונה macOS מבקש אישור: הגדרות המערכת > פרטיות ואבטחה > "פתח בכל זאת".'; } > "$BUILD/x/README.txt"
rm -f "$BUILD/x/LICENSE" "$BUILD/x/LICENSES.chromium.html" "$BUILD/x/version"
cp "$BUILD/x/README.txt" "$BUILD/README.txt"
TMP="$BUILD/mac.zip"; rm -f "$TMP"
(cd "$BUILD/x" && zip -q -r -y -9 -X "$TMP" "$NAME.app" README.txt)
mkdir -p "$(dirname "$OUT")"; cp "$TMP" "$OUT"
unzip -Z1 "$OUT" > "$BUILD/list.txt"   # (not piped into grep -q: with pipefail an early grep exit fails the pipe)
grep -qxF "$NAME.app/Contents/Resources/app/trust.json" "$BUILD/list.txt" || { echo "trust.json missing" >&2; exit 1; }
node "$HERE/harden.mjs" list "$R/app.asar" | sed "s|^|$NAME.app/Contents/Resources/app/|" >> "$BUILD/list.txt"
node "$HERE/harden.mjs" check-asar "$R/app.asar"
grep -q "<string>$ASAR_HASH</string>" "$BUNDLE/Contents/Info.plist" || { echo "ElectronAsarIntegrity missing in Info.plist" >&2; exit 1; }
for f in app.asar app/ui/splash.html app/lib/hercules.js app/lib/launch.js app/ui/assets/hercules/hercules-logo.png app/ui/assets/hercules/hercules-badge.png; do
  grep -qxF "$NAME.app/Contents/Resources/$f" "$BUILD/list.txt" || { echo "MISSING in zip: $f" >&2; exit 1; }
done
# the account page's cinematic (ui/assets/val-cinematic.*): the poster always, the clips whenever the app has them
for f in "$APP"/ui/assets/val-cinematic.jpg "$APP"/ui/assets/val-cinematic.webm "$APP"/ui/assets/val-cinematic.mp4; do
  if [ -f "$f" ]; then grep -qxF "$NAME.app/Contents/Resources/app/ui/assets/$(basename "$f")" "$BUILD/list.txt" || { echo "ui/assets/$(basename "$f") missing" >&2; exit 1; }
  elif [ "${f##*.}" = jpg ]; then echo "MISSING: $f (the cinematic's poster)" >&2; exit 1
  else echo "!! no $(basename "$f") yet: the account page shows the cinematic's poster only" >&2; fi
done
unzip -tq "$OUT"
if grep -q 'PRIVATE KEY' <(unzip -p "$OUT" "$NAME.app/Contents/Resources/app/*" "$NAME.app/Contents/Resources/app.asar" 2>/dev/null); then echo "a private key ended up in the zip" >&2; exit 1; fi
[ -z "${STAGE_DIR:-}" ] && rm -rf "$BUILD"
echo "Done: $OUT ($(du -h "$OUT" | cut -f1)), launcher $VERSION, darwin-$ARCH, key: $KEYSRC"
