# BatCave

Give people a clear view of their machine now and over time. Let them follow a reading to the exact process, even after it exits. Group only with evidence, show gaps honestly and keep monitoring local and light.

## Where to work

- The desktop app lives in `src/BatCave.App`. Keep long-lived state in the Rust store under `src-tauri/src`. Follow existing TypeScript, Svelte and CSS patterns. Keep browser fixtures deterministic.
- Preserve snake_case JSON across runtime, collector service, benchmarks and validation. Keep tests for these contracts and for persistence, collector math, authorization and migration.
- Keep settings, cache and logs in the [local data directories](README.md#local-data). Do not add outbound dependencies, analytics, uploads or remote logging.
- Privileged Windows collection uses the installed local service or an explicitly elevated process. Fall back to standard access when neither is available.

## Verification

- Use the [app runbook](src/BatCave.App/README.md) for setup, launch and [benchmarks](src/BatCave.App/README.md#benchmarking). Generated output goes under `artifacts/`.
- Run focused checks while iterating. Run full host-native validation once on the accepted candidate when packaging, shared runtime, or release behavior requires it. Use `scripts/validate-tauri.ps1` on Windows or `bash scripts/validate-tauri.sh` on Linux and macOS.
- For visible UI changes, use Computer Use to capture fresh native Tauri evidence. Label browser fixtures as layout-only. Never use fixture screenshots for product docs, PR evidence or final verification.

Keep commits scoped and imperative with the existing prefixes. PRs should include the change, linked task, validation and native captures for UI work.
