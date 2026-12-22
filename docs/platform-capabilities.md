# Platform capabilities

This document lists supported collectors and packages for BatCave Monitor 0.2. Each runtime sample reports its actual coverage. A supported collector can still return `held`, `partial`, or `unavailable` when its source is starting, denied, missing, or malformed.

## Telemetry sources and scope

| Surface | Windows | Linux | macOS |
| --- | --- | --- | --- |
| System CPU | Win32 system counters; native aggregate and kernel CPU | `/proc/stat`; native aggregate, kernel, and logical CPU deltas | sysinfo host CPU; estimated aggregate/logical CPU, kernel CPU unavailable |
| System memory | Win32 physical memory, commit, cache, and kernel pool counters | `/proc/meminfo`; native memory and swap | sysinfo host memory and swap; memory native, swap estimated |
| Host disk | PDH physical-disk totals/rates | Deduplicated `/sys/class/block` physical-device totals/rates | Deduplicated `IOBlockStorageDriver` byte counters; disk-image paths are excluded |
| Host network | Non-loopback interface aggregate | Non-loopback `/proc/net/dev` interface aggregate | Non-loopback interface aggregate from the kernel route table and per-interface 64-bit counters |
| Process identity and resources | Win32 process APIs | `/proc/<pid>` | Kernel process table (`KERN_PROC_ALL`) plus one libproc pass per process |
| Process read/write I/O | Win32 cumulative transfer counters | `/proc/<pid>/io` cumulative counters | libproc `proc_pid_rusage` cumulative counters |
| Process network | ETW IP socket payload attribution | Optional bpftrace/eBPF IP socket payload attribution | NStat IP socket payload attribution |
| Protected collection | Current elevated token or installed collector service | Normal host permissions apply | Normal host permissions apply |

The macOS host-disk number is a physical block-driver aggregate, not a sum of mounted APFS volumes or visible processes. Registry entry IDs deduplicate the source. Attaching a DMG may add an `IOBlockStorageDriver`, but its `IOHDIXController`/DiskImages registry path is excluded. If any eligible physical driver lacks a complete byte-counter pair, the whole host-disk metric fails closed to `unavailable`; it is not published as a partial host total. Device-set changes require a fresh baseline before rates resume.

The macOS host-network source excludes loopback interfaces and reads 64-bit byte counters per interface; the collector derives rates from counter deltas and holds the first sample and any counter regression. All three platforms publish `non_loopback_interface_aggregate`. macOS process rates come from XNU NStat TCP, UDP, and QUIC counters and publish `ip_socket_payload`.

NStat is a private XNU wire interface, not a private-framework dependency. BatCave opens one unprivileged nonblocking control socket and checks the revision-9 fields it consumes against small local TCP and UDP transfers on every session. All four socket endpoints, libproc process identity, and exact payload counters must match before a complete query can establish the baseline. The probes are excluded from app rates. This permits compatible descriptor growth without an OS-version cutoff. Rejected providers, unknown messages, unrequested extensions, malformed data, truncation, or failed qualification make attribution unavailable. Counter regression and dropped final counts mark the affected interval partial. No historical bytes are emitted as a live rate.

## Process failure semantics

macOS lists every process from the kernel process table, which needs no per-process permission, so processes owned by other users stay visible. Libproc probes then classify each field independently:

| Probe outcome | Row behavior | Metric behavior |
| --- | --- | --- |
| Process exited (`ESRCH`) | Drop the stale row as ordinary churn | No denied count and no rate baseline |
| Access denied (`EPERM`/`EACCES`) | Keep the row with kernel-table identity; `denied` only when every native probe is denied | Affected counters are unavailable with `access_denied` |
| Unsupported (`ENOSYS`/`ENOTSUP`) | Keep the row as partial | Affected field is explicitly unavailable with `unsupported_metric` |
| Other native failure | Keep the row as partial | Affected field is unavailable with `collector_failure` |
| Mixed success/failure | Keep independently successful fields | Row is partial; one failed probe does not discard successful measurements |

Process rates use PID plus start time and require compatible live cumulative-counter quality and source. A reused PID, denial, exit, counter reset, source change, or recovery from unavailable data establishes a new baseline and publishes zero rate until the next compatible sample. This prevents churn and permission changes from becoming synthetic I/O spikes.

## Distribution and CPU architecture

The table mirrors the [versioned machine contract](evidence/releases/platform-support-contract.v1.json) for cross-platform releases. The [native Linux packages](../README.md#linux-x86-64) for Fedora, Debian and Ubuntu ship separately.

| Profile | Minimum host | Host architecture/runtime | Contract release packages | Source proof | Oldest-host native proof |
| --- | --- | --- | --- | --- | --- |
| `windows-client-10-x86_64` | Windows 10 client `10.0.16299`+ | `x86_64` | NSIS | `source_enforced` | `pending` |
| `ubuntu-22.04-x86_64-glibc` | Ubuntu `22.04`+ | `x86_64`, glibc | deb, AppImage | `source_enforced` | `pending` |
| `debian-12-x86_64-glibc` | Debian `12`+ | `x86_64`, glibc | deb, AppImage | `source_enforced` | `pending` |
| `macos-12-arm64` | macOS `12.0`+ | Apple Silicon `arm64` | DMG, updater archive | `source_enforced` | `pending` |

`source_enforced` covers source, build and package checks. Native installation and runtime checks are separate. Linux builders use `ubuntu-22.04`. Package inspection requires x86-64 ELF payloads, no required symbol newer than `GLIBC_2.35`, and deb dependencies on `libgtk-3-0` and `libwebkit2gtk-4.1-0`.

Both packages use the host’s `libwayland-client.so.0`. Shipping the build machine’s copy can prevent newer Mesa drivers from opening a display, leaving a blank window. The package check rejects that file in the extracted payload.

Windows Server, Windows ARM64, Linux ARM64, macOS Intel `x86_64`, musl, unlisted Linux distributions, and unlisted package/host combinations are explicit non-claims. Benchmark scripts accepting an architecture label do not create platform support. macOS validation rejects warnings for the `aarch64-apple-darwin` target, and bundle verification requires an `arm64` Mach-O slice without an Intel slice, but oldest-supported macOS native proof remains pending.

Ad-hoc artifacts from `main` are internal validation builds. Versioned macOS releases additionally require Developer ID signing, notarization, and stapling. See [Release channels and verification](releases.md) for promotion details and [Runtime telemetry](runtime-telemetry.md) for the live quality contract.
