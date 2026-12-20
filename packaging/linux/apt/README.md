# BatCave APT packages

[Install BatCave](https://thegreencedar.github.io/BatCave/) on Debian 12 or 13 and Ubuntu 24.04 or 26.04, amd64. Each distribution uses its existing source under `/BatCave/apt/<distro>/<suite>/`. The embedded public key fingerprint is `CFEE E3ED 5BA3 5D37 91CB CA35 8DFD 4B3B 4FBF 438B`.

[Linux distribution candidates](../../../.github/workflows/linux-distribution.yml) builds the DEB on its target distribution. [build-deb.sh](build-deb.sh) reads the common packaging revision from the Fedora spec. The DEB version ends in `~<suite>`. The shared handoff uses a dot before the suite in the download filename.

The build mounts the pinned [LinuxRelease tools](https://github.com/TheGreenCedar/LinuxRelease/tree/main/apt) read-only and tests an isolated APT update with a disposable key. It checks desktop metadata, candidate selection and rejection of changed signatures or indexes. Package and desktop tests finish before the artifact is available for review.

## Publishing

Register the successful run in [LinuxRelease](https://github.com/TheGreenCedar/LinuxRelease). Keep production signing inside BatCave’s `apt-signing` environment, restricted to the individually approved signing tag. The signing job produces a signed archive. A separate check verifies all four signatures, package contents and the previous pool before the deployment can update `gh-pages`. Preserve the existing install page, source file hashes and key. Only announce availability after installation, upgrade and removal have passed against the public URLs.
