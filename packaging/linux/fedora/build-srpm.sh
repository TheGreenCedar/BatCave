#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 1 || ! -f "$1" || ! "${1##*/}" =~ ^batcave-monitor-([0-9]+\.[0-9]+\.[0-9]+)\.tar\.gz$ ]]; then
  echo "Usage: $0 path/to/batcave-monitor-X.Y.Z.tar.gz" >&2
  exit 2
fi
version="${BASH_REMATCH[1]}"
source_dir="$(cd -- "$(dirname -- "$1")" && pwd)"
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd -- "$script_dir/../../.." && pwd)"
topdir="$repo_root/artifacts/linux/fedora"
spec="$topdir/SPECS/batcave-monitor.spec"

# Keep the spec used by rpmbuild in sync with the archived release sources.
if ! tar -xOzf "$1" "batcave-monitor-$version/packaging/linux/fedora/batcave-monitor.spec.in" |
  cmp -s - "$script_dir/batcave-monitor.spec.in"; then
  echo "Fedora spec missing from archive or different from checkout." >&2
  exit 1
fi

mkdir -p "$topdir"/{SPECS,SRPMS}
sed "s/@VERSION@/$version/g" "$script_dir/batcave-monitor.spec.in" > "$spec"
rpmbuild -bs --define "_topdir $topdir" --define "_sourcedir $source_dir" "$spec"
