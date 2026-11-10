#!/usr/bin/env bash
# Rebuild the setup splash plugin (SplashWin.dll, committed next to the .nsi so a release build needs no compiler) and
# the Linux preview. Needs python3 + Pillow, x86_64-w64-mingw32-gcc (apt: gcc-mingw-w64-x86-64) and gcc.
#
#   launcher/build/installer/splash/build-plugin.sh [PREVIEW.png]
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FONT="$HERE/../../../app/ui/fonts/rubik-latin.woff2"
OUTDLL="$HERE/../plugins/amd64-unicode/SplashWin.dll"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
python3 -I "$HERE/gen-assets.py" "$HERE/logotype.png" "$FONT" "$TMP/splash_assets.h"
mkdir -p "$(dirname "$OUTDLL")"
x86_64-w64-mingw32-gcc -O2 -Wall -Wextra -Wno-missing-field-initializers -shared -s -static-libgcc -Wl,--no-insert-timestamp -I"$TMP" -I"$HERE" \
  -o "$OUTDLL" "$HERE/splashwin.c" "$HERE/render.c" -lgdi32 -luser32 -lm
echo "built $OUTDLL ($(du -h "$OUTDLL" | cut -f1))"
if [ -n "${1:-}" ]; then
  gcc -O2 -Wall -Wextra -I"$TMP" -I"$HERE" -o "$TMP/preview" "$HERE/render.c" "$HERE/preview.c" -lm
  python3 -I "$HERE/preview.py" "$TMP/preview" "$1"
  echo "preview $1"
fi
