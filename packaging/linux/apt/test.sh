#!/usr/bin/env bash
# Exercise one native .deb, or build a tiny local fixture when called without arguments.
set -euo pipefail
export LC_ALL=C
here=$(cd "$(dirname "$0")" && pwd)
[[ $# -le 1 ]] || { echo "Usage: test.sh [package.deb]" >&2; exit 1; }
for tool in apt-ftparchive apt-cache apt-get appstreamcli dpkg-deb gpg gpgv gpgconf python3; do
  command -v "$tool" >/dev/null || { echo "Missing $tool" >&2; exit 1; }
done

work=$(mktemp -d)
export GNUPGHOME=$work/gnupg
mkdir -m 0700 "$GNUPGHOME"
cleanup() {
  gpgconf --kill gpg-agent || true
  rm -rf -- "$work"
}
trap cleanup EXIT

if (( $# )); then
  deb=$(realpath "$1")
else
  deb=$work/fixture.deb
  root=$work/fixture
  mkdir -p "$root/DEBIAN" "$root/usr/share/"{metainfo,applications}
  cat > "$root/DEBIAN/control" <<'EOF'
Package: batcave-monitor
Version: 1.0.0-1~bookworm
Architecture: amd64
X-BatCave-Distribution: debian/bookworm
Maintainer: Test <test@example.invalid>
Description: Offline APT fixture
EOF
  cp "$here/../desktop/dev.batcave.monitor.metainfo.xml" "$root/usr/share/metainfo/"
  cp "$here/../desktop/dev.batcave.monitor.desktop" "$root/usr/share/applications/"
  for size in 64x64 128x128; do
    install -Dm644 "$here/../../../src/BatCave.App/src-tauri/icons/$size.png" \
      "$root/usr/share/icons/hicolor/$size/apps/dev.batcave.monitor.png"
  done
  dpkg-deb --build --root-owner-group "$root" "$deb"
fi
version=$(dpkg-deb --field "$deb" Version)
target=$(dpkg-deb --field "$deb" X-BatCave-Distribution)
suite=${target#*/}
gpg --batch --passphrase '' --quick-generate-key 'BatCave test <test@example.invalid>' rsa3072 sign 1d
fingerprint=$(gpg --batch --with-colons --list-keys | awk -F: '$1 == "fpr" { print $10; exit }')
repo=$work/repo
stage=(bash "$here/stage.sh" --uri https://example.invalid/batcave --fingerprint "$fingerprint" --arch amd64 --suite "$suite" --distro "${target%/*}")
if "${stage[@]}" --output "$repo" --version "99.0.0-99~$suite" "$deb"; then
  echo "Accepted an unexpected version" >&2
  exit 1
fi
"${stage[@]}" --output "$repo" --version "$version" "$deb"

dist=$repo/dists/$suite
catalog=$dist/main/dep11
gzip -dc "$catalog/Components-amd64.yml.gz" > "$work/catalog.yml"
appstreamcli convert "$work/catalog.yml" "$work/catalog.xml"
grep -Fq '<pkgname>batcave-monitor</pkgname>' "$work/catalog.xml"
grep -Fq '<id>dev.batcave.monitor</id>' "$work/catalog.xml"
for size in 64x64 128x128; do
  tar -tzf "$catalog/icons-$size.tar.gz" | grep -Fx 'dev.batcave.monitor.png'
done

# APT_CONFIG is read before apt.conf.d. Redirect even hook discovery to the fixture.
cd "$work"
mkdir -p etc/{apt.conf.d,sources.list.d,preferences.d,trusted.gpg.d} state/lists/partial cache/archives/partial log
export APT_CONFIG=$work/apt.conf
cat > "$APT_CONFIG" <<EOF
Dir::Etc "$work/etc";
Dir::State "$work/state";
Dir::State::status "$work/status";
Dir::Cache "$work/cache";
Dir::Log "$work/log";
APT::Architecture "amd64";
APT::Update::Error-Mode "any";
Acquire::Languages "none";
Acquire::IndexTargets::deb::DEP-11 {
  MetaKey "\$(COMPONENT)/dep11/Components-\$(NATIVE_ARCHITECTURE).yml";
  ShortDescription "DEP-11";
  Description "\$(RELEASE)/\$(COMPONENT) DEP-11 Metadata";
};
EOF
sed "s|^URIs: https://example.invalid/batcave$|URIs: file:$repo|" \
  "$repo/batcave-monitor.sources" > etc/sources.list.d/batcave-monitor.sources
grep -Fxq "URIs: file:$repo" etc/sources.list.d/batcave-monitor.sources
# Resolve the real package against the builder's installed libraries without
# writing to the system package database or enabling remote package sources.
if (( $# )); then
  awk -v RS="" -v ORS="\n\n" '$0 !~ /^Package: batcave-monitor\n/' /var/lib/dpkg/status > status
fi
cat >> status <<'EOF'
Package: batcave-monitor
Status: install ok installed
Architecture: amd64
Version: 0~fixture
Maintainer: Test <test@example.invalid>
Description: Previous release

EOF

# Start with empty lists for each negative check so APT cannot reuse valid cached data.
expect_rejection() {
  mkdir -p "$work/$1/partial"
  if apt-get -o Dir::State::lists="$work/$1" update > "$work/$1.log" 2>&1; then
    echo "APT accepted $1" >&2
    exit 1
  fi
  grep -Ei "$2" "$work/$1.log" || { cat "$work/$1.log" >&2; exit 1; }
}
mv "$dist/InRelease" signed
sed 's/^Label: .*/Label: Changed/' signed > "$dist/InRelease"
expect_rejection signature 'signature|BADSIG|invalid|not signed'
mv signed "$dist/InRelease"
index=$dist/main/binary-amd64/Packages
mv "$index" original
sed 's/^Package: .*/Package: changed-package/' original > "$index"
gzip -nc "$index" > "$index.gz"
expect_rejection index 'hash sum mismatch|unexpected size|checksum'
mv original "$index"
gzip -nc "$index" > "$index.gz"

apt-get update
compgen -G 'state/lists/*dep11*Components-amd64.yml*' >/dev/null
apt-cache policy batcave-monitor | tee policy
grep -Fxq "  Candidate: $version" policy
grep -Fxq '  Installed: 0~fixture' policy
apt-get -s install --only-upgrade batcave-monitor | grep '^Inst batcave-monitor '
mkdir download
cd download
apt-get download batcave-monitor
cmp "$deb" ./*.deb
echo "Verified signed APT update for $target $version"
