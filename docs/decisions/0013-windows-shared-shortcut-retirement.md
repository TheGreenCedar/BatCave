# Windows shared-shortcut retirement

- Status: historical shortcut retirement retained; installer-owned CommonPrograms projection approved for #216; native install and legacy migration proof remain outstanding
- Date: 2026-07-16
- Issues: #212, #214, #216

## Decision

The native provisioner alone owns the recorded `FOLDERID_CommonPrograms\BatCave.lnk` under the [ownership contract](../windows-start-lifecycle-plan.md). The installer omits stock shortcut pages, callbacks and path-based deletion. Postinstall and preuninstall retire the two historical links through the verified controller. On removal, the uninstaller clears jump lists. Updates preserve them.

The [template](../../src/BatCave.App/src-tauri/windows/installer-template.nsi) records the upstream Tauri CLI 2.13.0 commit and SHA-256. It keeps data removal interactive and exports the signed GUI and uninstaller for verification. The source test pins the full reviewed file. Compare each upgrade against the upstream template and included scripts, then inspect the generated installer before changing the pin.

The native verb resolves only `FOLDERID_PublicDesktop` and `FOLDERID_CommonPrograms`, pins the OS-returned paths and every ancestry directory without following reparse points or allowing delete sharing, and opens only `BatCave Monitor.lnk`. Handle-returned `\\?\UNC\server\share` paths are normalized back to canonical `\\server\share` form before they are compared with redirected known folders. It does not assume that Program Files, the public profile, ProgramData, or a redirected known folder is on `C:`. The invoking controller must first verify as the exact stable service image, recovery image, or semver-staged image under the OS-resolved Program Files product directory; those Program Files, install-directory, and controller handles remain pinned throughout retirement. The expected monitor target and working directory are derived from that verified install directory.

A present leaf must be a single-link, bounded regular file at the exact final path. While its no-write/no-delete-sharing handle remains open, the helper reads the bounded bytes from that handle and loads them into native `IShellLinkW` through an in-memory `IPersistStream`; `IPropertyStore` reads the AppUserModelID. Historical Tauri NSIS links store that string as `VT_BSTR`, while native property writers may return `VT_LPWSTR`; both string representations must decode to the exact fixed value. Every other variant fails closed. The exact target, arguments, icon, working directory, show state, hotkey, description, and AppUserModelID must match the historical Tauri contract. Only then is that same handle marked delete-pending. Unknown, replaced, redirected, reparse, hardlinked, malformed, or changed objects abort the installer rather than being deleted.

No shared parent or leaf ACL is rewritten. In particular, hardening only the link cannot compensate for `DELETE_CHILD` on its parent, and changing the machine-wide Common Programs ACL would alter an OS namespace owned by other products. The proof records the ACLs at both shared locations but does not require either OS-owned parent to deny standard-user deletion; authority comes from the pinned path ancestry, exact no-follow leaf identity and bytes, complete shortcut contract, revalidation, and same-handle delete-pending transition. Shortcut retirement is monotonic across update and rollback: once removed, a failed candidate does not restore the shared shortcut.

Upgrade preflight runs while a verified prior service generation is running. If an earlier installer was interrupted with a `Prepared` journal, the provisioner first restores and validates that prior generation before destructive preparation continues. Candidate commit repeats the absence gate after the candidate is running but before the upgrade journal can be finalized; a hostile or recreated collision rolls the candidate back and proves the prior digest running again. The stable install verb repeats the gate once more. On a fresh install, a failure after service creation runs the existing new-install rollback. Uninstall retains its retirement-before-service-mutation ordering.

## App Paths registration

Alongside the recorded Start projection, the installer owns the machine registration `HKLM\Software\Microsoft\Windows\CurrentVersion\App Paths\batcave-monitor.exe`. Its unnamed `REG_SZ` contains only the exact fixed Program Files monitor path; no `Path`, other named value, or subkey is permitted. Microsoft [documents App Paths](https://learn.microsoft.com/en-us/windows/win32/shell/app-registration) as the preferred per-application registration used by shell execution APIs and [classifies this location](https://learn.microsoft.com/en-us/windows/win32/winprog64/shared-registry-keys) as shared across WOW64 registry views on Windows 7 and newer; the [WOW64 access flags have no effect on shared keys](https://learn.microsoft.com/en-us/windows/win32/winprog64/accessing-an-alternate-registry-view). It is therefore one physical key rather than independent 32-bit and 64-bit registrations. App Paths does not promise a Start-menu entry, Search enumeration, or a pin, and BatCave makes none of those claims.

The native service provisioner owns this key under the same fixed stable, recovery, and staged controller authority as the service lifecycle. It opens the monitor executable without following reparse points, verifies the final fixed path and absence of untrusted writers, rejects a foreign or malformed registration, and uses an Administrators-owned protected DACL that grants standard users read access only. Creation is accepted only when `RegCreateKeyExW` reports a new 64-bit key. Rollback and uninstall revalidate the captured path, value shape, last-write time, owner, and DACL, then delete the same open key with `NtDeleteKey`; a replacement key is never adopted or removed.

Upgrade preparation preflights before any service mutation. Interrupted upgrade commit and finalization use the same rollback-coupled registration gate, so a missing legacy registration can be created during migration while any failure restores the prior service generation and removes only a key created by that attempt. Fresh install journals creation inside the new-service transaction. Uninstall preflights before stopping the service, waits for service deletion, and only then removes an unchanged exact registration. Service-absent cleanup remains idempotent. NSIS contains no direct App Paths registry operation and accepts no caller-selected key, target, view, or ACL.

This machine registration avoids user-profile inference: over-the-shoulder credentials, administrator or SYSTEM uninstall, logged-out users, and redirected profile folders do not change its owner or target. User-created pins and shortcuts remain user state rather than installer authority. User-facing `Win+R` guidance remains withheld until the exact package is exercised natively on the supported Windows host.

## Proof boundary

### Installer-owned Start entry

The owner approved one shared ordinary Start projection on 2026-09-27, reversing the earlier no-shared-entry restriction. The GUI per-user creator and its startup thread are removed atomically with native ownership. The [ownership contract](../windows-start-lifecycle-plan.md) defines the fixed CommonPrograms `BatCave.lnk`, immutable protected receipt, same-volume staging, identity-led recovery and same-handle cleanup. A missing receipt never authorizes adoption from matching bytes or a target; foreign or changed objects abort cleanup and preserve the target binaries.

CommonPrograms remains an ordinary Shell namespace. Users can delete or move entries and create their own copies or pins. Cleanup covers the unchanged recorded current projection; it does not crawl profiles or follow user-moved objects. Historical raw per-user `BatCave Monitor.lnk` entries have no trustworthy ownership receipt. Their bounded inventory is approved, but deletion requires a separate reviewed exact-path list; migration completion is not claimed here.

### Installer proof

Source tests prove the fixed hook ordering, controller selection, OS-known-folder and relocated-install handling (including verbatim UNC handle paths), exact two-location plan, exact shortcut contract, hostile identity rejection, handle-authorized shortcut and registry deletion, App Paths absent/exact/foreign policy, interrupted-transaction recovery ordering, and absence of ACL/profile-enumeration code. Private raw lifecycle evidence records the shared key's exact path and value shape, owner, DACL digest, last-write time, and fixed target without widening the sanitized public schema. Windows bundle validation and the protected release build both run the post-bundle verifier against `src-tauri/target/release/nsis/x64/installer.nsi`; it rejects stock shortcut operations and verifies the native hooks, update guard and jump-list cleanup.

Final App Paths acceptance still requires an exact built NSIS install, update, failed-update rollback, repair, and uninstall under real standard accounts, including over-the-shoulder elevation credentials. Every migrated installed stage must observe the exact shared registration; final uninstall must observe it absent. Source validation is not that attended native proof.

## Verification

```powershell
npm --prefix src/BatCave.App run test:windows-service-installer
npm --prefix src/BatCave.App run verify:windows-installer-generated -- src-tauri/target/release/nsis/x64/installer.nsi
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/validate-tauri.ps1 -BundleOnly
cargo test --manifest-path src/BatCave.App/src-tauri/Cargo.toml windows_shortcut_retirement
cargo clippy --manifest-path src/BatCave.App/src-tauri/Cargo.toml --all-targets -- -D warnings
```
