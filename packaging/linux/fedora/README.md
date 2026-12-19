# Fedora RPM and COPR

The target is Fedora 45 on x86_64. The source RPM carries the locked Rust
and npm dependencies for that architecture. Its build uses Fedora's Rust
and Cargo 1.100.1 or later and Node.js 26. Cargo and npm stay offline
during the RPM build.

## Build locally

Use a clean checkout of a stable release on Linux x86_64 with Node.js 26,
the project's Rust toolchain, and Fedora's `rpm-build`, `tar`, `gzip`,
`diffutils` and `sed`. From the repository root, prepare the sources once
with registry access and create the source RPM as a regular user.

```bash
bash packaging/linux/prepare-source.sh
version="$(node scripts/verify-release-version.mjs --print)"
bash packaging/linux/fedora/build-srpm.sh "artifacts/linux/source/batcave-monitor-$version.tar.gz"
out="$PWD/artifacts/linux/fedora"
nvr="$(rpmspec -q --srpm --qf '%{NAME}-%{VERSION}-%{RELEASE}' "$out/SPECS/batcave-monitor.spec")"
srpm="$out/SRPMS/$nvr.src.rpm"
rpm -qpl "$srpm"
```

Check that the source RPM contains the generated spec and the versioned
archive. For a packaging revision of an already published version, increase
`Release` in the spec template before preparing the sources.

With a configured Mock environment, rebuild in a fresh Fedora build root.
Mock resolves system packages before compiling BatCave.

```bash
mock -r fedora-45-x86_64 --resultdir "$out/mock" --rebuild "$srpm"
rpm -qpl "$out/mock"/batcave-monitor-"$version"-*.x86_64.rpm
```

The RPM checks validate the desktop entry and AppStream data, then run a
one-sample benchmark through both binaries. On a disposable Fedora desktop,
also check that the launcher opens the monitor, and that ordinary monitoring
works without enabling network attribution. The latter optionally uses
polkit, Python and DNF. The RPM leaves `bpftrace` optional.

## Publish through COPR

Use the [COPR direct upload workflow](https://docs.copr.fedorainfracloud.org/user_documentation.html)
with the approved source RPM. Configure a project for `fedora-45-x86_64`,
keep build networking disabled and enable **Generate AppStream metadata**.
Review the source archive and distribution notices before uploading.
A successful build can publish packages automatically.

Only when ready to publish, set `COPR_PROJECT` to the authorized
`owner/project` and run this from the same shell with an authenticated CLI.

```bash
copr-cli build "${COPR_PROJECT:?Set the approved owner/project}" "$srpm"
```

After publication, verify the signed package and the repository's AppStream
catalog on a clean Fedora desktop with the project enabled. Check that
`dev.batcave.monitor` resolves to `batcave-monitor` with the correct icon,
and that installation, launch and removal work before advertising the feed.
