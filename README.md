<p align="center">
  <img src="src/BatCave.App/src-tauri/icons/128x128.png" width="96" height="96" alt="BatCave Monitor icon">
</p>

<h1 align="center">BatCave Monitor</h1>

<p align="center">
  A local resource monitor for Windows, Linux, and Apple Silicon Macs.
</p>

[Download BatCave](https://github.com/TheGreenCedar/BatCave/releases/latest) · [Release notes](https://github.com/TheGreenCedar/BatCave/releases) · [How to read the graphs](docs/live-layout.md)

BatCave lets you go back to a spike in CPU, memory, disk or network activity and see which processes were running at that moment. Recent history stays on your machine for the current session.

![BatCave History on an Apple Silicon Mac. The four graphs share a timeline. Disk reads peak at 380 MB/s on the right.](docs/images/batcave-history-macos.jpg)

## Follow a spike

1. Open **History** and click a peak. The four graphs pause together while BatCave keeps collecting readings.
2. Choose a process from the list below the graphs. Its history opens at the same moment. You can inspect a process that has since quit as long as BatCave still has its readings.
3. Use the arrow keys to step through readings. Close the details pane and choose **Go live** to catch up.

For a quick check, **Overview** shows your machine and up to five leading workloads for the resource you select. **System details** opens all four graphs together. Select a heading to enlarge one graph and see details such as individual CPU cores or disk totals.

In **Explore**, search by name, path or process ID. Open an app to inspect its members, or turn off **Group processes** to see individual processes.

## Per-process network activity

Process-network attribution uses XNU NStat on supported macOS layouts, ETW on Windows, and optional eBPF probes on Linux. It measures IP socket payloads. If the collector lacks access or does not support the host, BatCave marks process traffic unavailable.

## Platform support

| Platform | Release target | Machine telemetry | Per-process network | Package |
| --- | --- | --- | --- | --- |
| Windows | Windows 10 `10.0.16299`+, x86-64 | Win32 and PDH | ETW; installed service for protected collection | NSIS |
| Linux | Ubuntu 22.04+ or Debian 12+, x86-64 glibc | `/proc` and `/sys` | Optional bpftrace/eBPF | deb, AppImage |
| macOS | macOS 12.0+, Apple Silicon | sysinfo, libproc, IOKit | XNU NStat | DMG, updater archive |

Intel Macs, Windows ARM64, Linux ARM64, musl, and unlisted operating-system profiles are not supported release targets. See [Platform capabilities](docs/platform-capabilities.md) for source coverage, permissions, failure behavior, and verification status.

## Install or update

Choose the Windows setup program, Apple Silicon disk image, or Linux AppImage or Debian package on the [latest release page](https://github.com/TheGreenCedar/BatCave/releases/latest).

On Windows, macOS and Linux AppImage, open **Settings → Updates → Check now** to look for a stable update. If you use the Debian package, install the new `.deb` through your package manager. BatCave only checks when you ask.

## Run from source

Use Node.js 24 and the Rust version in [rust-toolchain.toml](rust-toolchain.toml). On macOS, use Apple Silicon with Xcode Command Line Tools.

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

The Windows installer includes WebView2 for offline installation.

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

BatCave keeps settings, cache, and logs on your machine. It has no analytics, telemetry upload, remote logging, or background update checks. Use **Check now** in Settings to check for a release. Optional local AI models require a separate download action on Windows and Linux.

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
