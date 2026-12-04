#!/bin/sh
# Builds the NeonOS ISO. Needs Debian 13 (or the GitHub Actions workflow),
# root, live-build, nodejs + npm. Result: iso/neonos-<version>-amd64.iso
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VERSION="$(cat "$ROOT/VERSION")"
INC="$ROOT/iso/config/includes.chroot"

echo "==> 1/4 Building the TypeScript desktop shell"
cd "$ROOT/shell"
npm ci --no-audit --no-fund
npm run check

echo "==> 2/4 Copying NeonOS files into the image"
rm -rf "$INC/usr/bin" "$INC/usr/lib/neonos" "$INC/usr/lib/live" "$INC/usr/share/applications" "$INC/usr/share/neonos" "$INC/usr/share/wayland-sessions" "$INC/usr/share/polkit-1"
install -Dm755 "$ROOT/system/bin/neon-profile"  "$INC/usr/bin/neon-profile"
install -Dm755 "$ROOT/system/bin/neon-hwdetect" "$INC/usr/bin/neon-hwdetect"
install -Dm755 "$ROOT/system/bin/neon-session"  "$INC/usr/bin/neon-session"
install -Dm755 "$ROOT/system/bin/neon-shell"    "$INC/usr/bin/neon-shell"
install -Dm755 "$ROOT/system/bin/neon-settings" "$INC/usr/bin/neon-settings"
install -Dm755 "$ROOT/system/bin/neon-helper"   "$INC/usr/lib/neonos/neon-helper"
install -Dm644 "$ROOT/system/polkit/org.neonos.helper.policy" "$INC/usr/share/polkit-1/actions/org.neonos.helper.policy"
install -Dm644 "$ROOT/shell/dist/neon-shell.js" "$INC/usr/share/neonos/shell/neon-shell.js"
install -Dm644 "$ROOT/shell/dist/neon-settings.js" "$INC/usr/share/neonos/shell/neon-settings.js"
for f in "$ROOT"/session/applications/*.desktop; do install -Dm644 "$f" "$INC/usr/share/applications/$(basename "$f")"; done
install -Dm644 "$ROOT/session/neonos.desktop"   "$INC/usr/share/wayland-sessions/neonos.desktop"
install -Dm755 "$ROOT/session/live/1999-neonos-autologin" "$INC/usr/lib/live/config/1999-neonos-autologin"
for f in "$ROOT"/system/profiles/*.json;   do install -Dm644 "$f" "$INC/usr/share/neonos/profiles/$(basename "$f")"; done
for f in "$ROOT"/shell/themes/*.json;      do install -Dm644 "$f" "$INC/usr/share/neonos/themes/$(basename "$f")"; done
for f in "$ROOT"/system/wallpapers/*.png;      do install -Dm644 "$f" "$INC/usr/share/neonos/wallpapers/$(basename "$f")"; done
echo "$VERSION" > "$INC/usr/share/neonos/VERSION"

echo "==> 3/4 Running live-build (this takes 20-40 minutes)"
cd "$ROOT/iso"
lb clean
lb config
lb build

echo "==> 4/4 Done"
OUT="neonos-$VERSION-amd64.iso"
mv live-image-amd64.hybrid.iso "$OUT"
sha256sum "$OUT" > "$OUT.sha256"
ls -lh "$OUT"
