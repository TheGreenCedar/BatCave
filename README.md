<p align="center">
  <img src="src/BatCave.App/src-tauri/icons/128x128.png" width="96" height="96" alt="BatCave Monitor icon">
</p>

<h1 align="center">BatCave Monitor</h1>

<p align="center">
  A local resource monitor for Windows, Linux, and Apple Silicon Macs.
</p>

[Install or update](#install-or-update) · [Release notes](https://github.com/TheGreenCedar/BatCave/releases) · [How to read the graphs](docs/live-layout.md) · [Project page](https://rootandruntime.com/software/batcave-monitor)

**Overview** shows CPU, memory, disk and network activity. Select a resource to see which apps and processes use the most.

![BatCave Overview on macOS with Memory selected. The top five processes and groups appear beside the machine details.](docs/images/batcave-022-overview-macos.jpg)

## Follow a spike

1. Open **History** and click a peak. The four graphs pause together while BatCave keeps collecting readings.
2. Choose a process from the list below the graphs. Its history opens at the same moment. You can inspect a process that has since quit as long as BatCave still has its readings.
3. Use the arrow keys to step through readings. Close the details pane and choose **Go live** to catch up.

Recent history stays on your machine for the current session.

**System details** opens all four graphs together. Select a heading to enlarge one graph and see details such as individual CPU cores or disk totals.

In **Explore**, search by name, path or process ID. Open an app to inspect its members, or turn off **Group processes** to see individual processes.

## Per-process network activity

Process-network attribution uses XNU NStat on supported macOS layouts, ETW on Windows, and optional eBPF probes on Linux. It measures IP socket payloads. If the collector lacks access or does not support the host, BatCave marks process traffic unavailable.

## Install or update

### Linux x86-64

- **Fedora 45** — [Enable the shared COPR repository](https://github.com/TheGreenCedar/LinuxRelease#install-on-fedora-45-x86-64) to install and update the signed `batcave-monitor` RPM through DNF. For KDE Discover or GNOME Software, install the shared catalog first.
- **Debian 12 and 13, Ubuntu 24.04 and 26.04** — [Add the signed APT repository](https://thegreencedar.github.io/BatCave/) to install BatCave and get updates through APT.
- **Direct downloads** — Choose the [0.2.3 RPM or DEB for your distribution](https://github.com/TheGreenCedar/BatCave/releases/tag/linux-0.2.3-1). These files are unsigned. Check the SHA-256 checksum before installing. Download future updates manually unless you enable the repository.

### Cross-platform downloads

The [cross-platform release](https://github.com/TheGreenCedar/BatCave/releases/latest) includes the Windows installer, Apple Silicon disk image, Linux AppImage and generic Debian package.

Windows setup uses the WebView2 runtime already on your PC. If it’s missing, setup needs an internet connection to download it from Microsoft.

On Windows, macOS and Linux AppImage, open **Settings → Updates → Check now** to look for a stable update. BatCave only checks when you ask. If you use the generic Debian package, install the new `.deb` through your package manager.

## Platform support

This table covers the cross-platform release. See [Linux x86-64](#linux-x86-64) for the separate Fedora, Debian and Ubuntu packages.

| Platform | Release target | Machine telemetry | Per-process network | Package |
| --- | --- | --- | --- | --- |
| Windows | Windows 10 `10.0.16299`+, x86-64 | Win32 and PDH | ETW; installed service for protected collection | NSIS |
| Linux | Ubuntu 22.04+ or Debian 12+, x86-64 glibc | `/proc` and `/sys` | Optional bpftrace/eBPF | deb, AppImage |
| macOS | macOS 12.0+, Apple Silicon | sysinfo, libproc, IOKit | XNU NStat | DMG, updater archive |

Intel Macs, Windows ARM64, Linux ARM64, musl, and unlisted operating-system profiles are not supported release targets. See [Platform capabilities](docs/platform-capabilities.md) for source coverage, permissions, failure behavior, and verification status.

## Run from source

Use Node.js 26 and the Rust version in [rust-toolchain.toml](rust-toolchain.toml). On macOS, use Apple Silicon with Xcode Command Line Tools.

### macOS or Linux

```bash
# Linux only
bash scripts/install-linux-deps.sh

cd src/BatCave.App
npm install
cd ../..
bash scripts/run-dev.sh
```

On macOS, add the target once with `rustup target add aarch64-apple-darwin`. To enable optional Linux process-network attribution, install the extra probe with `bash scripts/install-linux-deps.sh --with-bpftrace`.

### Windows

```powershell
cd src\BatCave.App
npm install
cd ..\..
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/run-dev.ps1
```

## Build and verify

Run the platform validation workflow from the repository root.

```bash
# macOS or Linux
bash scripts/validate-tauri.sh
```

```powershell
# Windows
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/validate-tauri.ps1
```

These workflows cover the frontend checks, Rust formatting and tests, and the native bundle. macOS produces an Apple Silicon build only.

For layout work with deterministic sample data, use `bash scripts/run-dev.sh --web-only` or the Windows `-WebOnly` switch. Verify telemetry in the native app.

## Local data

BatCave keeps settings, cache, and logs on your machine. It has no analytics, telemetry upload, remote logging, or background update checks. Use **Check now** in Settings to check for a release.

Local state lives in the following directories.

- Windows — `%LOCALAPPDATA%\BatCaveMonitor`
- Linux — `$XDG_DATA_HOME/BatCaveMonitor` or `~/.local/share/BatCaveMonitor`
- macOS — `~/Library/Application Support/BatCaveMonitor`

See [Current-user state](docs/current-user-state.md) for ownership, retention, permissions, and cleanup behavior.

## Documentation

- [App runbook](src/BatCave.App/README.md) — development, validation, and troubleshooting
- [Live layout and inspection](docs/live-layout.md) covers keyboard controls, zoom and ranking
- [Runtime telemetry](docs/runtime-telemetry.md) — collectors, quality states, history, and benchmarks
- [Platform capabilities](docs/platform-capabilities.md) — supported sources, permissions, packages, and architectures
- [Release channels and verification](docs/releases.md) — versioning, signing, publication, and updates
- [Microsoft Store EXE preparation](docs/store/windows-submission-checklist.md) — package checks and submission requirements

## Contributing

Keep telemetry and storage local. Preserve the Rust/Tauri/Svelte boundaries and snake_case runtime contracts. Test the behavior you change, including how it fails, and use native app evidence for telemetry and visible UI changes.
