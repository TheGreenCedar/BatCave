#!/usr/bin/env bash
# Run in a clean Linux build checkout. The resulting archive builds without a network.
set -euo pipefail
cd "$(dirname "$0")/../.."

fail() { echo "prepare-source: $*" >&2; exit 1; }
[[ $(uname -sm) == "Linux x86_64" ]] || fail "Expected Linux x86_64"
paths=(LICENSE src/BatCave.App packaging/linux)
[[ -z $(git status --porcelain --untracked-files=all -- "${paths[@]}" scripts/verify-release-version.mjs) ]] ||
  fail "Commit the package inputs before preparing a source archive"
version=$(node scripts/verify-release-version.mjs --print)
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "Expected a stable Cargo version"
[[ $(node -p 'process.versions.node.split(".")[0]') == 26 ]] || fail "Use the project's Node 26 toolchain"
commit=$(git rev-parse HEAD)
name=batcave-monitor-$version
output=$PWD/artifacts/linux/source
mkdir -p "$output"
work=$(mktemp -d "$output/.prepare.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
git archive --format=tar --prefix="$name/" "$commit" -- "${paths[@]}" | tar -xf - -C "$work"
cd "$work/$name"
printf '%s\n' "$commit" > .source-commit
mkdir .cargo
cargo vendor --locked --versioned-dirs --manifest-path src/BatCave.App/src-tauri/Cargo.toml vendor > .cargo/config.toml
# Check that Cargo resolves this exact lockfile from the relative vendor path.
(cd src/BatCave.App/src-tauri && CARGO_HOME="$work/cargo-home" cargo metadata --frozen --format-version 1 >/dev/null)
(
  cd src/BatCave.App
  export npm_config_cache="$work/npm" npm_config_userconfig=/dev/null
  npm ci --ignore-scripts --no-audit --no-fund
  npm ci --offline --ignore-scripts --no-audit --no-fund
)
# Keep only the fresh content cache. Never include build paths, npm logs or credentials.
mkdir npm-cache
mv "$work/npm/_cacache" npm-cache/
cd "$work"
tar --sort=name --owner=0 --group=0 --numeric-owner --exclude="$name/src/BatCave.App/node_modules" \
  -cf - "$name" | gzip -n -1 > "$name.tar.gz"
mv "$name.tar.gz" "$output/"
cd "$output"
sha256sum "$name.tar.gz" | tee "$name.tar.gz.sha256"
