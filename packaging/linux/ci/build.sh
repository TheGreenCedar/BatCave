#!/usr/bin/env bash
# Work entirely in an ephemeral CI workspace. Only builder initialization has network access.
set -euo pipefail
[[ ${GITHUB_ACTIONS:-} == true ]] || { echo "Use a disposable GitHub runner" >&2; exit 2; }
cd "$(dirname "$0")/../../.."
version=$(node scripts/verify-release-version.mjs --print)
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
name=batcave-monitor-$version
input=$PWD/artifacts/linux/source
(cd "$input" && sha256sum -c "$name.tar.gz.sha256")
archive=$input/$name.tar.gz
[[ $(tar -xOzf "$archive" "$name/.source-commit") == "$GITHUB_SHA" ]]
image=batcave-build-$1
run=(docker run --rm --network none --user "$(id -u):$(id -g)" -e HOME=/tmp -e CARGO_BUILD_JOBS=2)
test_installed() {
  [[ $# == 2 && -f $2 ]]
  timeout 180 docker run --rm --network none \
    -v "$2:/candidate.$1:ro" -v "$PWD/packaging/linux/ci/installed.sh:/installed.sh:ro" \
    "$image" bash /installed.sh "$1" "$version" "$GITHUB_SHA"
}
if [[ $1 == fedora ]]; then
  sed "s/@VERSION@/$version/g" packaging/linux/fedora/batcave-monitor.spec.in > "$input/batcave-monitor.spec"
  tar -C "$input" -cf - batcave-monitor.spec -C "$GITHUB_WORKSPACE" packaging/linux/ci/Dockerfile.fedora |
    docker build -t "$image" -f packaging/linux/ci/Dockerfile.fedora -
  "${run[@]}" -v "$PWD:/build" -w /build "$image" bash -euo pipefail -c '
    bash packaging/linux/fedora/build-srpm.sh "$1"
    top=$PWD/artifacts/linux/fedora
    rpmbuild --rebuild --define "_topdir $top" --define "_smp_build_ncpus 2" "$top"/SRPMS/*.src.rpm
    cd "$top"
    rpms=(RPMS/x86_64/batcave-monitor-[0-9]*.x86_64.rpm)
    [[ ${#rpms[@]} == 1 ]]
    rpm -qpl "${rpms[0]}" | tee contents.txt
    grep -Fx /usr/bin/batcave-monitor-cli contents.txt
    grep -Fx /usr/share/metainfo/dev.batcave.monitor.metainfo.xml contents.txt
    sha256sum SRPMS/*.src.rpm "${rpms[@]}" > SHA256SUMS
  ' _ "/build/artifacts/linux/source/$name.tar.gz"
  test_installed rpm "$PWD"/artifacts/linux/fedora/RPMS/x86_64/batcave-monitor-[0-9]*.x86_64.rpm
  exit 0
fi
case $1 in
  bookworm|trixie) base=debian:$1 ;;
  noble|resolute) base=ubuntu:$1 ;;
  *) exit 2 ;;
esac
docker build --build-arg BASE="$base" -t "$image" - < packaging/linux/ci/Dockerfile.apt
mkdir "$RUNNER_TEMP/native"
tar -xzf "$archive" -C "$RUNNER_TEMP/native"
output=$PWD/artifacts/linux/apt
mkdir -p "$output"
# Only the pinned toolchains are shared. No host configuration or package caches.
"${run[@]}" -v "$(rustc --print sysroot):/opt/rust:ro" \
    -v "$(dirname "$(dirname "$(command -v node)")"):/opt/node:ro" \
    -v "$PWD/artifacts/linuxrelease:/linuxrelease:ro" \
    -v "$RUNNER_TEMP/native/$name:/build" -v "$output:/out" -w /build \
    "$image" bash -euo pipefail -c '
      bash packaging/linux/apt/build-deb.sh
      debs=(artifacts/linux/apt/*/"$1"/*.deb)
      [[ ${#debs[@]} == 1 ]]
      bash /linuxrelease/apt/test.sh --app batcave "${debs[0]}"
      cp "${debs[0]}" "${debs[0]}.sha256" /out/
    ' _ "$1"
test_installed deb "$output"/*.deb
