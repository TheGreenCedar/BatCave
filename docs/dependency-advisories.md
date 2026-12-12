# Dependency advisory policy

The weekly and manual **Dependency advisory audit** requires zero Rust vulnerabilities. The [reviewed baseline](../.github/security/cargo-audit-baseline.json) covers maintenance warnings only. The check rejects missing, changed, expired or unreviewed entries.

On December 12, 2026, the 0.2.1 build had four maintenance warnings. The Linux single-instance plugin uses three through `zbus`. The fourth, `chrono`, is an optional dependency of `serde_with`. It appears in the lockfile but is absent from the build tree even with all BatCave features enabled.

Recheck with `cargo audit --json` and `cargo tree --locked --target all --all-features -i PACKAGE` from `src/BatCave.App/src-tauri` on every Tauri upgrade and before the review expires. Record the owner, affected version, how the app uses it, what prevents removal and the next review date. Verify the Linux build and both packages.
