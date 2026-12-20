# Native Linux distribution candidates

BatCave has a separate [Linux distribution candidates workflow](../../.github/workflows/linux-distribution.yml). It builds packages for review and has no publication step. The existing GitHub Release workflow continues to produce the portable AppImage and downloadable DEB.

| Target (x86-64) | Artifact | How updates reach users after publication |
| --- | --- | --- |
| Fedora 45 | Binary RPM and a [source RPM for COPR](fedora/README.md) | DNF with the approved COPR project enabled |
| Ubuntu 24.04 and 26.04 | [Suite-specific DEB](apt/README.md) for noble or resolute | Signed APT repository for that Ubuntu release |
| Debian 12 and 13 | Suite-specific DEB for bookworm or trixie | Signed APT repository for that Debian release |

All native packages include the desktop monitor, benchmark CLI, application launcher, license, four icon sizes and [AppStream metadata](desktop/dev.batcave.monitor.metainfo.xml). The package name is `batcave-monitor`. Software centers also need repository catalog data. The APT staging tool creates this catalog and the Fedora project must enable AppStream generation. The optional per-process network probe is separate from basic monitoring.

## Build and inspect

Use the manual workflow on the intended commit with a stable Cargo version. Use `main` for release candidates. Package changes on `codex/linuxrelease` also run these checks during integration. The source job packs only committed project inputs, a fresh npm content cache and locked Cargo dependencies. It records the source SHA inside the archive. Keep the source archive and its checksum together. Each build checks that SHA and the archive digest before use. System dependency resolution happens when the disposable builder images are created. Compilation and package checks run as an ordinary user with external networking disabled.

The Fedora job rebuilds its source RPM and checks the binary package inventory. Each APT job builds against its target libraries, creates a test repository with a disposable signing key, tests APT upgrade selection, rejects altered metadata and compares the downloaded package to the original. A separate disposable offline container installs each package with DNF or dpkg. It verifies the installed app version, source commit and package type, checks saved settings across two runs as a standard user, exercises the installed benchmark CLI, then removes the package and checks that only user settings remain from the tested paths. This first check uses persistence proof mode.

Each target then installs the same package with its runtime dependencies in a fresh distribution image. An unprivileged user launches the installed desktop entry twice on an offline Xvfb display. The test opens Settings through accessibility controls, selects Ember and verifies it remains selected after a full quit and relaunch. A test tray host checks the real StatusNotifier icon and menu, then activates Hide, Show and Quit on each launch. Window visibility and process identity are checked separately. Closing the window still exits on systems without a tray.

Inspect the six screenshots per target in the `desktop-*` artifacts. Each target hands off its files only after the desktop checks pass. Require all five targets in one successful run. The test host replaces the desktop panel. Xvfb does not cover a particular GNOME extension, KDE panel, Wayland compositor or physical GPU.

The workflow retains the shared source for seven days and the five `linuxrelease-*` artifacts for 30 days. Each artifact includes the tested packages and a receipt binding the hashes to this run and source commit. It never requests production signing keys. The temporary APT signing key and test repository are discarded. The RPM candidate is unsigned. For manual preparation see the [Fedora](fedora/README.md) and [APT](apt/README.md) instructions.

## Before public availability

Review the source commit, licenses of bundled dependencies and package contents. Test each candidate on a clean desktop of the matching distribution. Check installation, application search, native launch, settings after restart, the package type in Diagnostics, upgrade from the previous version and removal. Check that optional network setup leaves ordinary monitoring available when declined.

Submit the successful run to [LinuxRelease](https://github.com/TheGreenCedar/LinuxRelease) for independent review. The shared process owns the COPR project, APT staging, promotion and repository checks. Each destination requires separate approval. A distribution candidate does not change the [supported release targets](../../docs/platform-capabilities.md).
