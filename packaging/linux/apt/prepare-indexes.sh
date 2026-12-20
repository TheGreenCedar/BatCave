#!/usr/bin/env bash
# Prepare the public files on an Ubuntu runner. No production key is needed.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
out=$PWD/artifacts/linux/indexes
work=$(mktemp -d)
export GNUPGHOME=$work/gpg
mkdir -m700 "$GNUPGHOME"
trap 'gpgconf --kill gpg-agent; rm -rf "$work"' EXIT
cd "$work"
tag=linux-0.2.3-1
while read -r digest filename; do
  curl --fail --silent --show-error --location --retry 3 -o "$filename" \
    "https://github.com/TheGreenCedar/BatCave/releases/download/$tag/$filename"
done < "$here/$tag.sha256"
sha256sum -c "$here/$tag.sha256"
# Exercise the same staging checks as publication. Discard test signatures and
# export only package files, catalog data and unsigned Release metadata.
gpg --batch --passphrase '' --quick-generate-key 'BatCave staging <test@example.invalid>' rsa3072 sign 1d
fingerprint=$(gpg --batch --with-colons --list-keys | awk -F: '$1=="fpr"{print $10; exit}')
for suite in bookworm trixie noble resolute; do
  case $suite in bookworm|trixie) distro=debian ;; *) distro=ubuntu ;; esac
  bash "$here/stage.sh" --output "$work/$suite" --fingerprint "$fingerprint" \
    --version "0.2.3-1~$suite" --distro "$distro" --suite "$suite" --arch amd64 \
    "$work/batcave-monitor_0.2.3-1.${suite}_amd64.deb"
  dest=$out/$distro/$suite
  mkdir -p "$dest/dists/$suite"
  mv "$suite/pool" "$dest/"
  mv "$suite/dists/$suite/"{Release,main} "$dest/dists/$suite/"
done
