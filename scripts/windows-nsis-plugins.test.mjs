import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const signer = "src/BatCave.App/src-tauri/windows/sign-artifact.ps1";
const pins = "scripts/windows-signing/nsis-plugins.json";

test("preserves only pinned NSIS plugins in Tauri's staging directory without invoking the signer", () => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), "batcave-plugins-"));
  try {
    const hashes = JSON.parse(fs.readFileSync(path.join(root, pins), "utf8"));
    assert.deepEqual(Object.keys(hashes).sort(), [
      "NSISdl.dll", "StartMenu.dll", "System.dll", "nsDialogs.dll", "nsis_tauri_utils.dll",
    ]);
    const plugins = path.join(fixture, "src/BatCave.App/src-tauri/target/release/nsis/x64/Plugins/x86-unicode");
    fs.mkdirSync(plugins, { recursive: true });
    for (const name of Object.keys(hashes)) {
      assert.match(hashes[name], /^[a-f0-9]{64}$/u);
      fs.writeFileSync(path.join(plugins, name), name);
      hashes[name] = createHash("sha256").update(name).digest("hex");
    }
    fs.mkdirSync(path.dirname(path.join(fixture, pins)), { recursive: true });
    fs.writeFileSync(path.join(fixture, pins), JSON.stringify(hashes));
    fs.mkdirSync(path.dirname(path.join(fixture, signer)), { recursive: true });
    fs.copyFileSync(path.join(root, signer), path.join(fixture, signer));
    const harness = path.join(fixture, "run.ps1");
    fs.writeFileSync(harness, `
$ErrorActionPreference = 'Stop'
$env:BATCAVE_WINDOWS_SIGNING_PROFILE = 'production'
$env:BATCAVE_ARTIFACT_SIGNING_DLIB = $env:BATCAVE_ARTIFACT_SIGNING_METADATA = $env:BATCAVE_SIGNTOOL_PATH = Join-Path $PSScriptRoot 'refuse.ps1'
Set-Content -LiteralPath $env:BATCAVE_SIGNTOOL_PATH -Value "throw 'SignTool must not run'"
function Get-AuthenticodeSignature { throw 'Plugin reached publisher signing path' }
$hook = Join-Path $PSScriptRoot '${signer}'
$plugins = $env:TEST_PLUGINS
foreach ($plugin in Get-ChildItem -LiteralPath $plugins) {
    & $hook -Path $plugin.FullName
    if ([IO.File]::ReadAllText($plugin.FullName) -cne $plugin.Name) { throw 'Plugin changed' }
}
function Assert-Rejected($file, $content) {
    [IO.File]::WriteAllText($file, $content)
    try { & $hook -Path $file }
    catch {
        if ($_.Exception.Message -notlike 'Unrecognized NSIS plugin*') { throw }
        return
    }
    throw "Unexpectedly accepted $file"
}
Assert-Rejected (Join-Path $plugins 'System.dll') 'modified'
Assert-Rejected (Join-Path $plugins 'unknown.DLL') 'System.dll'
Assert-Rejected (Join-Path $PSScriptRoot 'System.dll') 'System.dll'
`);
    const result = spawnSync(process.env.PWSH_PATH || "pwsh", ["-NoProfile", "-NonInteractive", "-File", harness], {
      encoding: "utf8", env: { ...process.env, TEST_PLUGINS: plugins },
    });
    assert.equal(result.status, 0, result.error?.message || result.stderr);
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
  }
});
