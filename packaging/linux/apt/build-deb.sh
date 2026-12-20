#!/usr/bin/env bash
# Run at the root of an unpacked source archive on the matching distro.
set -euo pipefail
export LC_ALL=C
umask 022
cd "$(dirname "$0")/../../.."
fail() { echo "build-deb: $*" >&2; exit 1; }
source /etc/os-release
case "$ID/$VERSION_CODENAME" in
  ubuntu/noble|ubuntu/resolute|debian/bookworm|debian/trixie) ;;
  *) fail "Unsupported suite $ID/$VERSION_CODENAME" ;;
esac
[[ $(dpkg --print-architecture) == amd64 ]] || fail "Expected amd64"
[[ $(node -p 'process.versions.node.split(".")[0]') == 26 ]] || fail "Expected Node 26"
[[ -f .source-commit && -s .cargo/config.toml && -d vendor && -d npm-cache ]] || fail "Use prepare-source.sh first"
BATCAVE_SOURCE_COMMIT_SHA=$(<.source-commit)
[[ $BATCAVE_SOURCE_COMMIT_SHA =~ ^[a-f0-9]{40}$ ]] || fail "Expected exact source commit"
export BATCAVE_SOURCE_COMMIT_SHA
app=$PWD/src/BatCave.App
native=$app/src-tauri
version=$(sed -nE '/^version = "([^"]+)"/{s//\1/p;q;}' "$native/Cargo.toml")
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "Expected stable Cargo version"
# Native packages for the same source share one packaging revision.
release=$(sed -nE 's/^Release:[[:space:]]+([1-9][0-9]*)%.*$/\1/p' packaging/linux/fedora/batcave-monitor.spec.in)
[[ $release =~ ^[1-9][0-9]*$ ]] || fail "Missing native package revision"
revision=$version-$release~$VERSION_CODENAME
out=$PWD/artifacts/linux/apt/$ID/$VERSION_CODENAME
mkdir -p "$out"
work=$(mktemp -d "$out/.build.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
export CARGO_HOME=$work/cargo CARGO_NET_OFFLINE=true npm_config_cache=$PWD/npm-cache npm_config_offline=true
(
  cd "$app"
  npm ci --offline --ignore-scripts --no-audit --no-fund
  npm run build
  cd src-tauri
  cargo build --release --frozen --features tauri/custom-protocol --bin batcave-monitor --bin batcave-monitor-cli
)

root=$work/debian/batcave-monitor
mkdir -p "$root/DEBIAN"
for binary in batcave-monitor batcave-monitor-cli; do
  install -Dm755 "$native/target/release/$binary" "$root/usr/bin/$binary"
  strip --strip-unneeded "$root/usr/bin/$binary"
done
id=dev.batcave.monitor
install -Dm644 packaging/linux/desktop/$id.desktop "$root/usr/share/applications/$id.desktop"
install -Dm644 packaging/linux/desktop/$id.metainfo.xml "$root/usr/share/metainfo/$id.metainfo.xml"
install -Dm644 LICENSE "$root/usr/share/doc/batcave-monitor/copyright"
for size in 32 64 128 256; do
  icon=${size}x${size}
  if [[ $size == 256 ]]; then icon=128x128@2x; fi
  install -Dm644 "$native/icons/$icon.png" "$root/usr/share/icons/hicolor/${size}x${size}/apps/$id.png"
done
desktop-file-validate "$root/usr/share/applications/$id.desktop"
appstreamcli validate --no-net "$root/usr/share/metainfo/$id.metainfo.xml"

# Let the target distribution resolve SONAMEs, including time64 package transitions.
cd "$work"
cat > debian/control <<'CONTROL'
Source: batcave-monitor
Section: utils
Priority: optional
Maintainer: TheGreenCedar <TheGreenCedar@users.noreply.github.com>

Package: batcave-monitor
Architecture: amd64
Depends: ${shlibs:Depends}, hicolor-icon-theme, libayatana-appindicator3-1
Description: Trace resource usage spikes to individual processes
 Inspect local CPU, memory, disk and network activity, including recent history.
 Includes BatCave Monitor and its command-line benchmark tool.
CONTROL
deps=$(dpkg-shlibdeps -O "$root"/usr/bin/* | sed -n 's/^shlibs:Depends=//p')
[[ $deps == *libgtk-3-* && $deps == *libwebkit2gtk-4.1-* ]] || fail "Missing desktop dependencies: $deps"
{
  sed -n '/^Package:/,$p' debian/control | sed "s/\${shlibs:Depends}/$deps/"
  sed -n '/^Section:/,/^Maintainer:/p' debian/control
  printf 'Installed-Size: %s\n' "$(du -sk "$root/usr" | cut -f1)"
  printf 'Version: %s\nX-BatCave-Distribution: %s/%s\n' "$revision" "$ID" "$VERSION_CODENAME"
  echo 'Homepage: https://github.com/TheGreenCedar/BatCave'
} > "$root/DEBIAN/control"
(cd "$root" && find usr -type f -print0 | sort -z | xargs -0 md5sum > DEBIAN/md5sums)
file=batcave-monitor_${revision}_amd64.deb
dpkg-deb --root-owner-group --build "$root" "$file"
dpkg-deb --info "$file"
dpkg-deb --contents "$file"
mv "$file" "$out/"
(cd "$out" && sha256sum "$file" | tee "$file.sha256")
