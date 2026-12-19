#!/usr/bin/env bash
# Stage one signed BatCave APT suite. Never touches an existing archive.
set -euo pipefail
export LC_ALL=C
umask 022

fail() { echo "stage.sh: $*" >&2; exit 1; }

uri= output= fingerprint= version= distro= suite= arch=
while (( $# >= 2 )); do
  case "$1" in
    --uri) uri=$2 ;;
    --output) output=$2 ;;
    --fingerprint) fingerprint=${2^^} ;;
    --version) version=$2 ;;
    --distro) distro=$2 ;;
    --suite) suite=$2 ;;
    --arch) arch=$2 ;;
    *) fail "Unknown option: $1" ;;
  esac
  shift 2
done
[[ $# == 1 && -f "$1" && -n "$output" ]] ||
  fail "Usage: stage.sh --output DIR --fingerprint FPR --version VERSION --distro DISTRO --suite SUITE --arch amd64 [--uri HTTPS_ROOT] FILE.deb"
if [[ -n $uri && ! $uri =~ ^https://[a-zA-Z0-9.-]+(:[0-9]+)?(/[a-zA-Z0-9._~-]+)*/?$ ]]; then
  fail "Expected a public HTTPS repository root without credentials, queries or fragments"
fi
case "$distro/$suite" in
  debian/bookworm|debian/trixie|ubuntu/noble|ubuntu/resolute) ;;
  *) fail "Unsupported distribution: $distro/$suite" ;;
esac
[[ "$arch" == amd64 ]] || fail "Expected amd64"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+-[1-9][0-9]*~$suite$ ]] || fail "Expected a stable version with a ~$suite revision"
[[ "$fingerprint" =~ ^[0-9A-F]{40}$ ]] || fail "Expected a full primary key fingerprint"
[[ "${GNUPGHOME:-}" == /* && -d "$GNUPGHOME" ]] || fail "Set GNUPGHOME to an absolute signing directory"
[[ ! -e "$output" && ! -L "$output" ]] || fail "Output must be a new directory"

here=$(cd "$(dirname "$0")" && pwd)
mkdir -p -- "$(dirname "$output")"
work=$(mktemp -d "$(dirname "$output")/.apt-stage.XXXXXXXX")
work=$(realpath "$work")
trap 'rm -rf -- "$work"' EXIT
repo=$work/repo
pool=pool/main/b/batcave-monitor
deb=$pool/batcave-monitor_${version}_$arch.deb
dist=dists/$suite
binary=$dist/main/binary-$arch
catalog=$dist/main/dep11
mkdir -p "$repo/$pool" "$repo/$binary" "$repo/$catalog"
install -m 0644 -- "$1" "$repo/$deb"

(
  cd "$repo"
  check_field() {
    local actual
    actual=$(dpkg-deb --field "$deb" "$1")
    [[ "$actual" == "$2" ]] || fail "Expected $1 '$2', found '$actual'"
  }
  check_field Package batcave-monitor
  check_field Version "$version"
  check_field Architecture "$arch"
  check_field X-BatCave-Distribution "$distro/$suite"

  apt-ftparchive packages pool > "$binary/Packages"
  grep -Fxq "Filename: $deb" "$binary/Packages" || fail "Missing package in index"
  dpkg-deb --fsys-tarfile "$deb" | python3 "$here/catalog.py" "$catalog"
  for index in "$binary/Packages" "$catalog/Components-$arch.yml" "$catalog"/icons-*.tar; do
    gzip -n -c "$index" > "$index.gz"
  done

  apt-ftparchive -o APT::FTPArchive::Release::Origin=BatCave \
    -o APT::FTPArchive::Release::Label=BatCave \
    -o APT::FTPArchive::Release::Suite="$suite" \
    -o APT::FTPArchive::Release::Codename="$suite" \
    -o APT::FTPArchive::Release::Components=main \
    -o APT::FTPArchive::Release::Architectures="$arch" \
    release "$dist" > "$work/Release"
  mv "$work/Release" "$dist/Release"
  (
    cd "$dist"
    for index in main/binary-*/* main/dep11/*; do
      for hash in sha256sum sha512sum; do
        digest=$("$hash" "$index")
        awk -v digest="${digest%% *}" -v path="$index" \
          '$1 == digest && $3 == path { found = 1 } END { exit !found }' Release ||
          fail "Missing $hash for $index"
      done
    done
  )

  keyring=$repo/batcave-archive-keyring.gpg
  gpg --batch --export-options export-minimal --export "$fingerprint" > "$keyring"
  [[ -s "$keyring" ]] || fail "Signing key not found"
  if [[ -n $uri ]]; then
    # deb822 supports repository-scoped inline keys on every targeted suite.
    {
      printf 'Types: deb\nURIs: %s\nSuites: %s\nComponents: main\nArchitectures: %s\nSigned-By:\n' "$uri" "$suite" "$arch"
      gpg --batch --armor --export-options export-minimal --export "$fingerprint" |
        sed -e 's/^$/./' -e 's/^/ /'
    } > batcave-monitor.sources
  fi
  signer=(gpg --batch --local-user "$fingerprint" --digest-algo SHA256)
  "${signer[@]}" --clearsign --output "$dist/InRelease" "$dist/Release"
  "${signer[@]}" --armor --detach-sign --output "$dist/Release.gpg" "$dist/Release"
  gpgv --keyring "$keyring" "$dist/InRelease"
  gpgv --keyring "$keyring" "$dist/Release.gpg" "$dist/Release"
)
mv -Tn -- "$repo" "$output"
[[ ! -e "$repo" ]] || fail "Output already exists"
echo "Staged signed $distro/$suite $arch $version in $output"
