# Local APT repository

Stage one amd64 repository per target. Build the package on that distribution with
[`build-deb.sh`](build-deb.sh) from the unpacked [prepared source archive](../prepare-source.sh).
Supported pairs are Debian bookworm and trixie, Ubuntu noble and resolute.

## Test without installing

Use Bash, apt, apt-utils, dpkg, gnupg, gpgv, appstream, python3, gzip and tar.
Run as an ordinary user from the repository root. With no argument, the test
builds a tiny fixture and simulates its upgrade. Pass a real package to test its
metadata, upgrade candidate and download.

```bash
bash packaging/linux/apt/test.sh
bash packaging/linux/apt/test.sh artifacts/linux/apt/ubuntu/noble/*.deb
```

Each run creates a disposable signing key, package database, APT configuration,
lists and cache. It tests rejection of a modified signature or package index,
refreshes a local `file:` source and compares the download with the original.
The test archive and private key are deleted on exit.

## Stage a signed archive

Set `GNUPGHOME` to an absolute path to the signing directory and
`APT_SIGNING_FINGERPRINT` to the full primary key fingerprint. Use a fresh
output path for each candidate. Set `APT_REPOSITORY_URI` to the planned HTTPS
root for this distribution and suite. The staging script writes that URI to a
deb822 source file without contacting it. Omit `--uri` to skip that file.
Run the following commands from the unpacked source root.

```bash
suite=noble
distro=ubuntu
version=$(sed -nE '/^version = "([^"]+)"/{s//\1/p;q;}' src/BatCave.App/src-tauri/Cargo.toml)
revision="$version-1~$suite"
bash packaging/linux/apt/stage.sh \
  --output "artifacts/linux/staged/$distro/$suite/$revision" \
  --uri "${APT_REPOSITORY_URI:?Set the planned HTTPS repository root}" \
  --fingerprint "$APT_SIGNING_FINGERPRINT" --version "$revision" \
  --distro "$distro" --suite "$suite" --arch amd64 \
  "artifacts/linux/apt/$distro/$suite/batcave-monitor_${revision}_amd64.deb"
```

The root contains `pool/`, `dists/<suite>/` and a public keyring. The signed
Release covers the package index, DEP-11 AppStream catalog and both icon archives.
The script leaves existing directories intact and never registers a source,
installs packages or publishes files.

The optional `batcave-monitor.sources` file embeds the public signing key for
this repository only. Verify its fingerprint independently before distributing
the file. Once the repository is published, users can put that file in
`/etc/apt/sources.list.d/`, refresh APT and install `batcave-monitor`.
For updates, keep the URI and suite stable, increase the package version and
retain previously referenced pool files while switching indexes.
