#!/usr/bin/env sh
# Eva OS One-Click Full Bootable Linux Kernel ISO Builder Helper
# Run on a Linux host (Debian/Ubuntu/Fedora/Arch/Alpine) with extracted ISO files.
set -eu

ARCH="x86_64"
DUAL_BOOT=0
STRICT_SHA=0
while [ $# -gt 0 ]; do
  case "$1" in
    --arch) if [ $# -ge 2 ]; then shift; case "$1" in x86_64|aarch64) ARCH="$1" ;; esac; fi ;;
    --dual-boot) DUAL_BOOT=1 ;;
    --verify-sha256) STRICT_SHA=1 ;;
  esac
  shift || true
done

if [ ! -f "./BUILDISO.SH" ]; then
  echo "[eva-build] Error: extract your Eva OS ISO files into this directory first (missing ./BUILDISO.SH)."
  exit 1
fi

MISSING=""
for tool in curl xorriso grub-mkrescue; do
  command -v "$tool" >/dev/null 2>&1 || MISSING="$MISSING $tool"
done
if [ -n "$MISSING" ]; then
  echo "[eva-build] Missing required Linux tool(s):$MISSING"
  echo "[eva-build] Debian/Ubuntu: sudo apt install -y curl xorriso grub-pc-bin grub-efi-amd64-bin mtools squashfs-tools os-prober"
  echo "[eva-build] Fedora       : sudo dnf install -y curl xorriso grub2-tools grub2-efi-x64-modules mtools squashfs-tools os-prober"
  echo "[eva-build] Arch         : sudo pacman -S --needed curl xorriso grub mtools squashfs-tools os-prober"
  exit 1
fi

EXTRA=""
[ "$DUAL_BOOT" -eq 1 ] && EXTRA="$EXTRA --dual-boot"
[ "$STRICT_SHA" -eq 1 ] && EXTRA="$EXTRA --verify-sha256"

# shellcheck disable=SC2086
exec sh ./BUILDISO.SH --fetch-kernel --arch "$ARCH" $EXTRA
