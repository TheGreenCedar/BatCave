#!/usr/bin/env bash
# Install the downloaded candidate with normal dependency resolution on the runner.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true ]]
case $1 in
  fedora)
    base=registry.fedoraproject.org/fedora:45
    (cd candidate/fedora && sha256sum -c SHA256SUMS)
    package=(candidate/fedora/RPMS/x86_64/batcave-monitor-[0-9]*.x86_64.rpm)
    install='dnf -y install /candidate.rpm dbus-daemon xorg-x11-server-Xvfb python3-dbus python3-gobject-base at-spi2-core xdotool dejavu-sans-fonts'
    ;;
  bookworm|trixie|noble|resolute)
    case $1 in bookworm|trixie) base=debian:$1 ;; *) base=ubuntu:$1 ;; esac
    (cd candidate/apt && sha256sum -c *.deb.sha256)
    package=(candidate/apt/*~"$1"_amd64.deb)
    install='apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends /candidate.deb dbus-daemon xvfb python3-dbus python3-gi gir1.2-atspi-2.0 gir1.2-gtk-3.0 at-spi2-core xdotool fonts-dejavu-core libglib2.0-bin'
    ;;
  *) exit 2 ;;
esac
[[ ${#package[@]} == 1 && -f $package ]]
sha256sum "$package"
mkdir -p desktop
chmod g+w desktop
context=$(mktemp -d)
cp "$package" "$context/"
# Keep the app offline and isolate it from the runner checkout and credentials.
{
  printf 'FROM %s\nCOPY %s /candidate.%s\nRUN %s && mkdir -p /tmp/.X11-unix && chmod 1777 /tmp/.X11-unix\n' "$base" "${package##*/}" "${package##*.}" "$install"
} | docker build -t desktop -f - "$context"
docker run --rm --network none --shm-size=1g --user "nobody:$(id -g)" \
  -v "$PWD/packaging/linux/ci:/tests:ro" -v "$PWD/desktop:/evidence" \
  desktop bash -euc '
    export HOME=$(mktemp -d) XDG_RUNTIME_DIR=$(mktemp -d) DISPLAY=:98 GDK_BACKEND=x11 LANG=C.UTF-8
    Xvfb "$DISPLAY" -screen 0 1600x1000x24 -nolisten tcp -noreset &
    for i in {1..50}; do xdotool getdisplaygeometry 2>/dev/null && break; sleep 0.1; done
    dbus-run-session -- python3 -u /tests/desktop.py
  '
