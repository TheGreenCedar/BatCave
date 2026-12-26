import "./windows-nsis-plugins.test.mjs";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  buildWindowsStorePreflightReceipt,
  validateWindowsStoreListing,
} from "./validate-windows-store-preflight.mjs";
import { validateWindowsSigningInventory } from "./verify-release-candidate.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const json = (file) => JSON.parse(read(file));
const sourceSha = "0123456789abcdef0123456789abcdef01234567";
const webViewException = {
  name: "MicrosoftEdgeWebview2Setup.exe",
  url: "https://msedge.sf.dl.delivery.mp.microsoft.com/filestreamingservice/files/9712cd13-5db8-48a4-8252-116d1e072184/MicrosoftEdgeWebview2Setup.exe",
  bytes: 1860304,
  sha256: "baa78c71c5615533a1ee0c4d2ca2ea3fd24dae01965f9033ac530a61b5aa93a0",
  signature_index: 0,
};

test("production builder preserves packaged signed GUI bytes through updater verification", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "batcave-builder-order-"));
  try {
    const run = (missingExport, acceptTamper = false) => {
      const fixture = path.join(root, missingExport ? "missing-export" : acceptTamper ? "accepted-tamper" : "complete");
      const scripts = path.join(fixture, "scripts");
      const tauri = path.join(fixture, "src/BatCave.App/src-tauri");
      const target = path.join(tauri, "target/release");
      for (const directory of [scripts, path.join(tauri, "windows"), path.join(target, "bundle/nsis")]) {
        fs.mkdirSync(directory, { recursive: true });
      }
      fs.copyFileSync(path.join(ROOT, "scripts/build-signed-windows-release.ps1"), path.join(scripts, "build-signed-windows-release.ps1"));
      for (const name of ["batcave-monitor.exe", "batcave-monitor-cli.exe", "batcave-collector-service.exe"]) {
        fs.writeFileSync(path.join(target, name), `unsigned ${name}`);
      }
      fs.copyFileSync(path.join(ROOT, "src/BatCave.App/src-tauri/windows/sign-artifact.ps1"), path.join(tauri, "windows/sign-artifact.ps1"));
      fs.writeFileSync(path.join(scripts, "write-windows-signature-inventory.ps1"), `
param([string]$Phase, [string[]]$Path, [string]$OutputPath, [string]$GeneratedInstallerScript)
Add-Content -LiteralPath $env:TEST_EVENTS -Value ($Phase + '-inventory')
$files = @($Path | ForEach-Object {
    @{ name = [IO.Path]::GetFileName($_); sha256 = 'sha256:' + (Get-FileHash -LiteralPath $_ -Algorithm SHA256).Hash.ToLowerInvariant() }
})
@{ files = $files } | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $OutputPath
`);
      const signTool = path.join(fixture, "signtool.ps1");
      fs.writeFileSync(signTool, `
if ($args[0] -eq 'sign') {
    $file = $args[-1]
    [IO.File]::AppendAllText($file, '|signed')
    (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash | Set-Content -LiteralPath ($file + '.signature-hash')
    $global:LASTEXITCODE = 0
} else { $global:LASTEXITCODE = $(if ($env:TEST_ACCEPT_TAMPER -eq 'true') { 0 } else { 1 }) }
`);
      // A native executable boundary keeps the real builder unchanged on every test host.
      fs.copyFileSync(process.execPath, path.join(fixture, "verifier-runtime"));
      fs.writeFileSync(path.join(fixture, "verifier.cjs"), `
const fs = require('node:fs');
fs.appendFileSync(process.env.TEST_EVENTS, 'updater-verify\\n');
fs.copyFileSync(process.argv[1], process.argv[4]);
process.exit(0);
`);
      const harness = path.join(fixture, "run.ps1");
      fs.writeFileSync(harness, `
$ErrorActionPreference = 'Stop'
Set-Variable IsWindows $true -Force
if (-not ('System.Management.Automation.SignatureStatus' -as [type])) {
    Add-Type 'namespace System.Management.Automation { public enum SignatureStatus { Valid, NotSigned, HashMismatch } }'
}
function Get-AuthenticodeSignature([string]$LiteralPath) {
    $status = [System.Management.Automation.SignatureStatus]::NotSigned
    if (Test-Path -LiteralPath ($LiteralPath + '.signature-hash')) {
        $hash = (Get-FileHash -LiteralPath $LiteralPath -Algorithm SHA256).Hash
        $signedHash = (Get-Content -LiteralPath ($LiteralPath + '.signature-hash') -Raw).Trim()
        $status = if ($hash -eq $signedHash) { [System.Management.Automation.SignatureStatus]::Valid } else { [System.Management.Automation.SignatureStatus]::HashMismatch }
    }
    [pscustomobject]@{ Status = $status; SignerCertificate = [pscustomobject]@{ Subject = 'CN=Albert Najjar' }; TimeStamperCertificate = [pscustomobject]@{} }
}
function npm {
    $tauri = Join-Path $env:TEST_FIXTURE 'src/BatCave.App/src-tauri'
    $target = Join-Path $tauri 'target/release'
    $installer = Join-Path $target 'bundle/nsis/BatCave Monitor_0.2.1-rc.1_x64-setup.exe'
    if ($args -contains 'bundle') {
        Add-Content -LiteralPath $env:TEST_EVENTS -Value 'bundle'
        $gui = Join-Path $target 'batcave-monitor.exe'
        $original = [IO.File]::ReadAllText($gui)
        [IO.File]::WriteAllText($gui, $original.Replace('unsigned', 'nsis-patched'))
        & (Join-Path $tauri 'windows/sign-artifact.ps1') -Path $gui
        Copy-Item -LiteralPath $gui -Destination (Join-Path $env:TEST_FIXTURE 'packaged-gui.exe')
        if ($env:TEST_MISSING_EXPORT -ne 'true' -and $env:BATCAVE_SIGNED_GUI_EXPORT_PATH) {
            Copy-Item -LiteralPath $gui -Destination $env:BATCAVE_SIGNED_GUI_EXPORT_PATH
            Copy-Item -LiteralPath $env:BATCAVE_SIGNED_GUI_EXPORT_PATH -Destination (Join-Path $env:TEST_FIXTURE 'exported-gui.exe')
        }
        [IO.File]::WriteAllText($gui, $original)
        [IO.File]::WriteAllText($env:BATCAVE_UNINSTALLER_EXPORT_PATH, 'signed uninstaller')
        [IO.File]::WriteAllText($installer, 'signed installer with packaged GUI')
    } elseif ($args -contains 'signer') {
        Add-Content -LiteralPath $env:TEST_EVENTS -Value 'updater-sign'
        [IO.File]::WriteAllText($installer + '.sig', 'updater signature')
    }
    $global:LASTEXITCODE = 0
}
function cargo {
    Add-Content -LiteralPath $env:TEST_EVENTS -Value ('cargo-' + $args[0])
    $tauri = Join-Path $env:TEST_FIXTURE 'src/BatCave.App/src-tauri'
    if ($args[0] -eq 'build' -and $args -contains 'batcave-verify-updater-signature') {
        Copy-Item -LiteralPath (Join-Path $env:TEST_FIXTURE 'verifier-runtime') -Destination (Join-Path $tauri 'target/release/batcave-verify-updater-signature.exe')
    }
    if ($args[0] -eq 'run' -and $args -contains 'batcave-verify-updater-signature') { Copy-Item -LiteralPath $args[-4] -Destination $args[-1] }
    $global:LASTEXITCODE = 0
}
try {
    & (Join-Path $env:TEST_FIXTURE 'scripts/build-signed-windows-release.ps1') -EvidenceDirectory (Join-Path $env:TEST_FIXTURE 'evidence')
    Add-Content -LiteralPath $env:TEST_EVENTS -Value 'builder-returned'
} catch { [Console]::Error.WriteLine($_.Exception.Message); exit 1 }
if (Test-Path -LiteralPath variable:\\LASTEXITCODE) { exit $LASTEXITCODE }
`);
      const result = spawnSync(process.env.PWSH_PATH || "pwsh", ["-NoProfile", "-NonInteractive", "-File", harness], {
        encoding: "utf8",
        env: {
          ...process.env,
          TEST_FIXTURE: fixture,
          TEST_EVENTS: path.join(fixture, "events.txt"),
          TEST_MISSING_EXPORT: String(missingExport),
          TEST_ACCEPT_TAMPER: String(acceptTamper),
          BATCAVE_WINDOWS_SIGNING_PROFILE: "production",
          BATCAVE_SOURCE_COMMIT_SHA: sourceSha,
          BATCAVE_ARTIFACT_SIGNING_DLIB: signTool,
          BATCAVE_ARTIFACT_SIGNING_METADATA: signTool,
          BATCAVE_SIGNTOOL_PATH: signTool,
          BATCAVE_SIGNED_GUI_EXPORT_PATH: "",
          TAURI_SIGNING_PRIVATE_KEY: "fixture",
          TAURI_SIGNING_PRIVATE_KEY_PASSWORD: "fixture",
          NODE_OPTIONS: `--require=${JSON.stringify(path.join(fixture, "verifier.cjs"))}`,
        },
      });
      const eventsFile = path.join(fixture, "events.txt");
      const events = fs.existsSync(eventsFile) ? fs.readFileSync(eventsFile, "utf8").trim().split(/\r?\n/u) : [];
      return { result, fixture, target, events };
    };
    const acceptedTamper = run(false, true);
    assert.equal(acceptedTamper.result.status, 1, acceptedTamper.result.stderr);
    assert.match(acceptedTamper.result.stderr, /Byte-tampered installer unexpectedly passed/u);
    assert.equal(fs.existsSync(path.join(acceptedTamper.fixture, "evidence/windows-release-signing-receipt.json")), false);
    assert.ok(!acceptedTamper.events.includes("builder-returned"));
    const complete = run(false);
    assert.equal(complete.result.status, 0, complete.result.stderr || complete.result.error?.message);
    const packaged = fs.readFileSync(path.join(complete.fixture, "packaged-gui.exe"));
    assert.equal(packaged.toString(), "nsis-patched batcave-monitor.exe|signed");
    assert.deepEqual(fs.readFileSync(path.join(complete.fixture, "exported-gui.exe")), packaged);
    assert.deepEqual(fs.readFileSync(path.join(complete.target, "batcave-monitor.exe")), packaged);
    const expectedDigest = `sha256:${crypto.createHash("sha256").update(packaged).digest("hex")}`;
    for (const phase of ["inner", "final"]) {
      const inventory = JSON.parse(fs.readFileSync(path.join(complete.fixture, `evidence/windows-signatures-${phase}.json`), "utf8"));
      assert.equal(inventory.files.find(({ name }) => name === "batcave-monitor.exe").sha256, expectedDigest);
      const expected = ["batcave-collector-service.exe", "batcave-monitor-cli.exe", "batcave-monitor.exe"];
      if (phase === "final") expected.push("uninstall.exe", "BatCave Monitor_0.2.1-rc.1_x64-setup.exe");
      assert.deepEqual(inventory.files.map(({ name }) => name).sort(), expected.sort());
    }
    assert.deepEqual(complete.events, ["cargo-build", "bundle", "inner-inventory", "updater-sign", "updater-verify", "final-inventory", "builder-returned"]);
    const receipt = JSON.parse(fs.readFileSync(path.join(complete.fixture, "evidence/windows-release-signing-receipt.json"), "utf8"));
    assert.equal(receipt.tamper_probe, "rejected");
    const missing = run(true);
    assert.equal(missing.result.status, 1, missing.result.stderr);
    assert.deepEqual(missing.events, ["cargo-build", "bundle"], "missing GUI export must fail before inventory or updater signing");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("production inventory verifies the signed installer, embedded bootstrapper and owned executables", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "batcave-signature-inventory-"));
  try {
    const tag = "v0.2.1-rc.1";
    const rawInstallerName = "BatCave Monitor_0.2.1-rc.1_x64-setup.exe";
    const installerName = "BatCave.Monitor_0.2.1-rc.1_x64-setup.exe";
    const contract = json("scripts/windows-signing/artifact-signing-contract.v1.json");
    const bootstrapper = webViewException.name;
    const names = [...contract.batcave_owned_files, bootstrapper, rawInstallerName];
    for (const name of names) fs.writeFileSync(path.join(root, name), `fixture bytes for ${name}`);
    const inputs = path.join(root, "inputs.json");
    fs.writeFileSync(inputs, JSON.stringify(names.filter((name) => name !== bootstrapper).map((name) => path.join(root, name))));
    const generatedInstaller = path.join(root, "installer.nsi");
    const generated = [
      '!define INSTALLWEBVIEW2MODE "embedBootstrapper"',
      `!define WEBVIEW2BOOTSTRAPPERPATH "${path.join(root, bootstrapper)}"`,
      '!define WEBVIEW2INSTALLERPATH ""',
      '!define MAINBINARYSRCPATH "batcave-monitor.exe"',
      '!include "webview2.nsh"',
      'File "${MAINBINARYSRCPATH}"',
      'File /a "/oname=batcave-collector-service.exe" "batcave-collector-service.exe"',
      "",
    ].join("\n");
    fs.writeFileSync(generatedInstaller, generated);
    fs.writeFileSync(path.join(root, "webview2.nsh"), [
      'File "/oname=$TEMP\\MicrosoftEdgeWebview2Setup.exe" "${WEBVIEW2BOOTSTRAPPERPATH}"',
      'File "/oname=$TEMP\\MicrosoftEdgeWebView2RuntimeInstaller.exe" "${WEBVIEW2INSTALLERPATH}"',
    ].join("\n"));
    const tool = path.join(root, "signtool.ps1");
    fs.writeFileSync(tool, `
[IO.File]::AppendAllLines($env:TEST_TOOL_CALLS, [string[]]@($args[-1]))
[IO.File]::AppendAllLines($env:TEST_TOOL_ARGUMENTS, [string[]]@(ConvertTo-Json -InputObject @($args) -Compress))
$name = [IO.Path]::GetFileName($args[-1])
$dualSignature = $name -eq $env:TEST_DUAL_SIGNATURE_FILE
$global:LASTEXITCODE = $(if ($env:TEST_REJECT_TRUST -eq 'true' -or ($dualSignature -and ($args -contains '/all' -or $env:TEST_REJECT_PRIMARY -eq 'true'))) { 1 } else { 0 })
if ($global:LASTEXITCODE -ne 0) { 'SignTool Error: EdgeBuild untrusted root diagnostic' }
if ($env:TEST_NO_TIMESTAMP -ne 'true' -and $name -ne $env:TEST_NO_TIMESTAMP_FILE) { "The signature is timestamped: $env:TEST_TIMESTAMP" }
`);
    const harness = path.join(root, "inventory-test.ps1");
    fs.writeFileSync(harness, `
$ErrorActionPreference = 'Stop'
Set-Variable IsWindows $true -Force
if (-not ('System.Management.Automation.SignatureStatus' -as [type])) {
    Add-Type 'namespace System.Management.Automation { public enum SignatureStatus { Valid, NotSigned, HashMismatch } }'
}
$key = [Security.Cryptography.RSA]::Create(2048)
function New-TestCertificate([string]$Subject) {
    $request = [Security.Cryptography.X509Certificates.CertificateRequest]::new(
        $Subject, $key, [Security.Cryptography.HashAlgorithmName]::SHA256,
        [Security.Cryptography.RSASignaturePadding]::Pkcs1)
    return $request.CreateSelfSigned([DateTimeOffset]::UtcNow.AddDays(-1), [DateTimeOffset]::UtcNow.AddDays(1))
}
$batcave = New-TestCertificate 'CN=Albert Najjar'
$microsoft = New-TestCertificate 'CN=Microsoft Corporation'
function Get-AuthenticodeSignature([string]$LiteralPath) {
    [IO.File]::AppendAllLines($env:TEST_SIGNATURE_CALLS, [string[]]@($LiteralPath))
    $name = [IO.Path]::GetFileName($LiteralPath)
    $upstream = $name -ceq 'MicrosoftEdgeWebview2Setup.exe'
    $installer = $name -like 'BatCave*setup.exe'
    return [pscustomobject]@{
        Status = $(if (($installer -and $env:TEST_REJECT_SIGNATURE -eq 'true') -or $name -eq $env:TEST_REJECT_SIGNATURE_FILE) {
            [System.Management.Automation.SignatureStatus]::HashMismatch
        } else { [System.Management.Automation.SignatureStatus]::Valid })
        SignerCertificate = $(if ($name -eq $env:TEST_REJECT_PUBLISHER_FILE) { $batcave } elseif ($upstream -or ($installer -and $env:TEST_REJECT_PUBLISHER -eq 'true')) { $microsoft } else { $batcave })
        TimeStamperCertificate = $(if ($name -ne $env:TEST_NO_TIMESTAMP_CERT_FILE) { $microsoft })
    }
}
try {
    $paths = @(Get-Content -LiteralPath $env:TEST_INPUTS -Raw | ConvertFrom-Json)
    & $env:TEST_WRITER -Phase final -Path $paths -GeneratedInstallerScript $env:TEST_GENERATED_INSTALLER -OutputPath $env:TEST_OUTPUT
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
} finally {
    $batcave.Dispose()
    $microsoft.Dispose()
    $key.Dispose()
}
`);
    const output = path.join(root, "inventory.json");
    const signatureCalls = path.join(root, "signature-calls.txt");
    const toolCalls = path.join(root, "tool-calls.txt");
    const toolArguments = path.join(root, "tool-arguments.jsonl");
    const run = (overrides = {}) => spawnSync(
      process.env.PWSH_PATH || "pwsh",
      ["-NoProfile", "-NonInteractive", "-File", harness],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          BATCAVE_WINDOWS_SIGNING_PROFILE: "production",
          BATCAVE_SOURCE_COMMIT_SHA: sourceSha,
          BATCAVE_SIGNTOOL_PATH: tool,
          TEST_WRITER: path.join(ROOT, "scripts/write-windows-signature-inventory.ps1"),
          TEST_INPUTS: inputs,
          TEST_GENERATED_INSTALLER: generatedInstaller,
          TEST_OUTPUT: output,
          TEST_SIGNATURE_CALLS: signatureCalls,
          TEST_TOOL_CALLS: toolCalls,
          TEST_TOOL_ARGUMENTS: toolArguments,
          TEST_TIMESTAMP: "Fri Oct 16 12:39:05 2026",
          ...overrides,
        },
      },
    );
    const result = run();
    assert.equal(result.status, 0, result.stderr || result.error?.message);
    const inventory = JSON.parse(fs.readFileSync(output, "utf8"));
    const digest = (name) => `sha256:${crypto.createHash("sha256").update(fs.readFileSync(path.join(root, name))).digest("hex")}`;
    const installer = inventory.files.find(({ name }) => name === installerName);
    assert.ok(installer, "inventory must use the public release name");
    assert.equal(installer.sha256, digest(rawInstallerName));
    assert.equal(installer.publisher_subject, "CN=Albert Najjar");
    assert.equal(inventory.files.length, 6);
    const upstream = inventory.files.find(({ name }) => name === bootstrapper);
    assert.equal(upstream.sha256, digest(bootstrapper));
    assert.equal(upstream.disposition, "upstream_preserved");
    assert.ok(inventory.files.every((file) => file.signtool_policy === "pa_all"));
    const calls = fs.readFileSync(toolArguments, "utf8").trim().split(/\r?\n/u).map((line) => JSON.parse(line));
    for (const name of names) {
      const file = path.join(root, name);
      assert.deepEqual(calls.find((args) => args.at(-1) === file), ["verify", "/pa", "/all", "/v", file]);
      assert.equal(fs.readFileSync(file, "utf8"), `fixture bytes for ${name}`);
    }
    const utcTimestamp = (day) => new Date(2026, 9, day, 12, 39, 5).toISOString().replace(".000Z", "Z");
    assert.ok(inventory.files.every((file) => file.rfc3161_timestamp_utc === utcTimestamp(16)));
    assert.equal(fs.existsSync(path.join(root, installerName)), false);
    for (const log of [signatureCalls, toolCalls]) {
      assert.deepEqual(fs.readFileSync(log, "utf8").trim().split(/\r?\n/u).sort(),
        names.map((name) => path.join(root, name)).sort());
    }
    for (const timestamp of ["Fri Oct 2 12:39:05 2026", "Fri Oct  2 12:39:05 2026", "Fri Oct 02 12:39:05 2026"]) {
      const padded = run({ TEST_TIMESTAMP: timestamp });
      assert.equal(padded.status, 0, padded.stderr);
      const parsed = JSON.parse(fs.readFileSync(output, "utf8"));
      assert.ok(parsed.files.every((file) => file.rfc3161_timestamp_utc === utcTimestamp(2)), timestamp);
    }
    for (const timestamp of ["Fri Oct 32 12:39:05 2026", "Thu Oct 16 12:39:05 2026", "Fri Oct 16 25:39:05 2026", "2026-10-16T12:39:05Z"]) {
      fs.rmSync(output, { force: true });
      const malformed = run({ TEST_TIMESTAMP: timestamp });
      assert.equal(malformed.status, 1, timestamp);
      assert.ok(malformed.stderr.includes(timestamp), malformed.stderr);
      assert.equal(fs.existsSync(output), false);
    }
    for (const [input, message] of [
      ["TEST_REJECT_SIGNATURE", /has invalid Authenticode status HashMismatch/u],
      ["TEST_REJECT_PUBLISHER", /has unexpected publisher CN=Microsoft Corporation/u],
      ["TEST_REJECT_TRUST", /SignTool trust verification failed/u],
      ["TEST_NO_TIMESTAMP", /SignTool did not report a verified timestamp/u],
    ]) {
      const rejected = run({ [input]: "true" });
      assert.equal(rejected.status, 1, rejected.stderr);
      assert.match(rejected.stderr, message);
    }

    // Pin fixture bytes only in the isolated writer. Verify the production pin below.
    const fixtureScripts = path.join(root, "scripts");
    fs.mkdirSync(path.join(fixtureScripts, "windows-signing"), { recursive: true });
    const fixtureWriter = path.join(fixtureScripts, "write-windows-signature-inventory.ps1");
    fs.copyFileSync(path.join(ROOT, "scripts/write-windows-signature-inventory.ps1"), fixtureWriter);
    contract.upstream_primary_signature_exception = { ...webViewException, sha256: digest(bootstrapper).slice(7) };
    fs.writeFileSync(path.join(fixtureScripts, "windows-signing/artifact-signing-contract.v1.json"), JSON.stringify(contract));
    const exceptionRun = (overrides = {}) => {
      fs.rmSync(output, { force: true });
      fs.rmSync(toolArguments, { force: true });
      return run({ TEST_WRITER: fixtureWriter, TEST_DUAL_SIGNATURE_FILE: bootstrapper, ...overrides });
    };
    const argumentsFor = (name) => fs.readFileSync(toolArguments, "utf8").trim().split(/\r?\n/u)
      .map((line) => JSON.parse(line)).filter((args) => args.at(-1) === path.join(root, name));
    const all = (name) => ["verify", "/pa", "/all", "/v", path.join(root, name)];
    const trusted = exceptionRun({ TEST_DUAL_SIGNATURE_FILE: "" });
    assert.equal(trusted.status, 0, trusted.stderr);
    assert.deepEqual(argumentsFor(bootstrapper), [all(bootstrapper)]);
    const trustedInventory = JSON.parse(fs.readFileSync(output, "utf8"));
    assert.ok(trustedInventory.files.every((file) => file.signtool_policy === "pa_all"));
    const accepted = exceptionRun();
    assert.equal(accepted.status, 0, accepted.stderr);
    const exceptedInventory = JSON.parse(fs.readFileSync(output, "utf8"));
    assert.equal(exceptedInventory.files.find(({ name }) => name === bootstrapper).signtool_policy, "pa_primary_0");
    assert.deepEqual(argumentsFor(bootstrapper), [
      all(bootstrapper), ["verify", "/pa", "/ds", "0", "/v", path.join(root, bootstrapper)],
    ]);
    for (const name of names) {
      if (name !== bootstrapper) assert.deepEqual(argumentsFor(name), [all(name)]);
      assert.equal(fs.readFileSync(path.join(root, name), "utf8"), `fixture bytes for ${name}`);
    }
    for (const overrides of [
      { TEST_REJECT_PRIMARY: "true" },
      { TEST_REJECT_SIGNATURE_FILE: bootstrapper },
      { TEST_REJECT_PUBLISHER_FILE: bootstrapper },
      { TEST_NO_TIMESTAMP_CERT_FILE: bootstrapper },
      { TEST_NO_TIMESTAMP_FILE: bootstrapper },
    ]) {
      const rejected = exceptionRun(overrides);
      assert.equal(rejected.status, 1, JSON.stringify(overrides));
      assert.equal(fs.existsSync(output), false);
      if (overrides.TEST_REJECT_PRIMARY) assert.match(rejected.stderr, /EdgeBuild untrusted root diagnostic/u);
    }
    for (const name of [bootstrapper, "batcave-monitor.exe"]) {
      fs.writeFileSync(path.join(root, name), name === bootstrapper ? "changed upstream bytes" : `fixture bytes for ${bootstrapper}`);
      const rejected = exceptionRun({ TEST_DUAL_SIGNATURE_FILE: name });
      assert.equal(rejected.status, 1, rejected.stderr);
      assert.deepEqual(argumentsFor(name), [all(name)]);
      assert.match(rejected.stderr, /EdgeBuild untrusted root diagnostic/u);
      assert.equal(fs.existsSync(output), false);
      fs.writeFileSync(path.join(root, name), `fixture bytes for ${name}`);
    }
    for (const [script, message] of [
      [generated.replace("embedBootstrapper", "offlineInstaller"), /embedBootstrapper/u],
      [generated.replace(path.join(root, bootstrapper), ""), /WEBVIEW2BOOTSTRAPPERPATH/u],
      [generated.replace("WEBVIEW2BOOTSTRAPPERPATH", "UNEXPECTEDPATH"), /WEBVIEW2BOOTSTRAPPERPATH/u],
      [generated.replace(bootstrapper, "other.exe"), /WEBVIEW2BOOTSTRAPPERPATH/u],
      [generated.replace('INSTALLERPATH ""', 'INSTALLERPATH "runtime.exe"'), /WEBVIEW2INSTALLERPATH/u],
      [generated.replace('!define WEBVIEW2INSTALLERPATH ""', ""), /WEBVIEW2INSTALLERPATH/u],
      [generated + '!define INSTALLWEBVIEW2MODE "downloadBootstrapper"', /INSTALLWEBVIEW2MODE/u],
      [generated + 'File "unexpected.dll"', /unexpected embedded PE/u],
      [generated + 'File "batcave-monitor-cli.exe"', /unexpected embedded PE/u],
      [generated + 'File /a "/oname=unexpected.exe" "renamed.dat"', /unexpected embedded PE/u],
      [undefined, /requires the generated NSIS script/u],
    ]) {
      fs.rmSync(output, { force: true });
      if (script) fs.writeFileSync(generatedInstaller, script);
      const rejected = run({ TEST_GENERATED_INSTALLER: script ? generatedInstaller : "" });
      assert.equal(rejected.status, 1, rejected.stderr);
      assert.match(rejected.stderr, message);
      assert.equal(fs.existsSync(output), false);
    }
    fs.writeFileSync(generatedInstaller, generated);
    fs.appendFileSync(path.join(root, "webview2.nsh"), '\nFile "MicrosoftEdgeWebView2RuntimeInstallerX64.exe"\n');
    const extra = run();
    assert.equal(extra.status, 1, extra.stderr);
    assert.match(extra.stderr, /unexpected embedded PE/u);
    assert.equal(fs.existsSync(output), false);
    const assets = [
      [installerName, rawInstallerName],
      ["batcave-monitor.exe", "batcave-monitor.exe"],
      ["batcave-monitor-cli.exe", "batcave-monitor-cli.exe"],
    ].map(([name, rawName]) => ({ name, digest: digest(rawName) }));
    assert.equal(validateWindowsSigningInventory(inventory, tag, sourceSha, assets), inventory);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("pins the OIDC identity and every new signing tool input", () => {
  const contract = json("scripts/windows-signing/artifact-signing-contract.v1.json");
  assert.equal(contract.publisher.subject, "CN=Albert Najjar");
  assert.equal(contract.oidc.environment, "release");
  assert.equal(contract.oidc.federated_subject, "repo:TheGreenCedar/BatCave:environment:release");
  assert.equal(contract.oidc.required_role, "Artifact Signing Certificate Profile Signer");
  assert.match(contract.oidc.azure_login.commit, /^[0-9a-f]{40}$/u);
  assert.deepEqual(
    contract.client_packages.map(({ id, version, sha256 }) => [id, version, sha256.length]),
    [
      ["Microsoft.ArtifactSigning.Client", "1.0.151", 64],
      ["Microsoft.Windows.SDK.BuildTools", "10.0.28000.3231", 64],
    ],
  );
  assert.equal(contract.timestamp.protocol, "rfc3161");
  assert.equal(contract.timestamp.url, "http://timestamp.acs.microsoft.com/");
  assert.deepEqual(contract.batcave_owned_files, [
    "batcave-collector-service.exe",
    "batcave-monitor-cli.exe",
    "batcave-monitor.exe",
    "uninstall.exe",
  ]);
  assert.deepEqual(contract.upstream_files, [webViewException.name]);
  assert.deepEqual(contract.upstream_primary_signature_exception, webViewException);
});

test("keeps the local signing test profile isolated from production evidence", () => {
  const testProfile = read("scripts/test-windows-signing-profile.ps1");
  const candidateVerifier = read("scripts/verify-release-candidate.mjs");
  const validationWorkflow = read(".github/workflows/validation.yml");
  assert.match(testProfile, /CN=BatCave Artifact Signing Test/u);
  assert.match(testProfile, /New-SelfSignedCertificate/u);
  assert.match(testProfile, /byte-tampered signing test fixture/u);
  assert.match(testProfile, /Cert:\\CurrentUser\\My/u);
  assert.match(testProfile, /Remove-Item -LiteralPath "Cert:\\CurrentUser\\My/u);
  assert.match(testProfile, /SignatureStatus\]::NotTrusted/u);
  assert.match(testProfile, /SignatureStatus\]::HashMismatch/u);
  assert.match(testProfile, /\$global:LASTEXITCODE = 0/u);
  assert.doesNotMatch(testProfile, /-addstore Root/u);
  assert.doesNotMatch(testProfile, /-delstore Root/u);
  assert.doesNotMatch(testProfile, /X509Store/u);
  assert.doesNotMatch(testProfile, /timestamp\.acs\.microsoft\.com/u);
  assert.match(
    validationWorkflow,
    /test-windows-signing-profile\.ps1[\s\S]*-SignToolPath \$env:BATCAVE_SIGNTOOL_PATH$/mu,
  );
  assert.match(candidateVerifier, /inventory\.profile !== "production"/u);
});

test("keeps optional Artifact Signing isolated and preserves its byte order", () => {
  const workflow = read(".github/workflows/release.yml");
  const releaseConfig = json("src/BatCave.App/src-tauri/tauri.windows.release.conf.json");
  const normalConfig = json("src/BatCave.App/src-tauri/tauri.windows.conf.json");
  const signer = read("src/BatCave.App/src-tauri/windows/sign-artifact.ps1");
  const builder = read("scripts/build-signed-windows-release.ps1");
  const inventoryWriter = read("scripts/write-windows-signature-inventory.ps1");
  const metadata = read("scripts/prepare-artifact-signing-metadata.ps1");
  const unsignedJob = workflow.slice(workflow.indexOf("\n  windows:"), workflow.indexOf("\n  windows_signed:"));
  const signedJob = workflow.slice(workflow.indexOf("\n  windows_signed:"), workflow.indexOf("\n  linux:"));
  const signingContract = json("scripts/windows-signing/artifact-signing-contract.v1.json");

  assert.equal(normalConfig.bundle.windows.nsis.compression, "none");
  assert.equal(normalConfig.bundle.windows.webviewInstallMode.type, "embedBootstrapper");
  assert.equal(normalConfig.bundle.windows.signCommand, undefined);
  assert.equal(releaseConfig.bundle.createUpdaterArtifacts, false);
  assert.match(releaseConfig.bundle.windows.signCommand, /windows\/sign-artifact\.ps1/u);
  assert.doesNotMatch(unsignedJob, /Azure\/login|AZURE_|BATCAVE_WINDOWS_SIGNING_PROFILE|windows-signing-evidence|environment:|id-token:/u);
  assert.match(unsignedJob, /if: needs.prepare.outputs.windows_signing == 'unsigned'/u);
  assert.match(unsignedJob, /Bundle Windows with updater signing/u);
  assert.match(unsignedJob, /tauri -- build --config src-tauri\/tauri.updater.conf.json --ci/u);
  assert.match(unsignedJob, /Verify finalized Windows updater signature[\s\S]*--bin batcave-verify-updater-signature/u);
  assert.match(signedJob, /if: needs.prepare.outputs.windows_signing == 'azure'/u);
  assert.match(signedJob, /environment: release/u);
  assert.match(signedJob, /permissions:\s+contents: read\s+id-token: write/u);
  assert.ok(signedJob.includes(`Azure/login@${signingContract.oidc.azure_login.commit}`));
  assert.match(signedJob, /BATCAVE_WINDOWS_SIGNING_PROFILE: production/u);
  assert.ok(signedJob.indexOf("Validate protected Azure signing inputs") < signedJob.indexOf("Azure/login@"));
  assert.ok(signedJob.indexOf("Azure/login@") < signedJob.indexOf("prepare-artifact-signing-metadata.ps1"));
  const webview = signedJob.indexOf("prepare-windows-webview.ps1");
  assert.ok(webview > 0 && webview < signedJob.indexOf("Azure/login@"));
  assert.match(read(".github/workflows/validation.yml"), /prepare-windows-webview.ps1/u);
  const signedBuild = signedJob.indexOf("run: ./scripts/build-signed-windows-release.ps1");
  const generatedContract = signedJob.indexOf("npm run verify:windows-installer-generated");
  const finalizedSignature = signedJob.indexOf("target/release/batcave-verify-updater-signature.exe");
  const collect = signedJob.indexOf("name: Collect Windows distributables");
  assert.ok(signedBuild > 0 && signedBuild < generatedContract && generatedContract < finalizedSignature && finalizedSignature < collect);
  assert.doesNotMatch(signedJob.slice(signedBuild), /cargo\s+(?:run|build|check|test)\b/u);
  assert.doesNotMatch(signedJob.slice(finalizedSignature, collect), /signtool\s+sign|tauri\s+(?:build|bundle)|sign-artifact\.ps1/u);
  assert.match(signedJob, /name: windows-signing-evidence-\$\{\{ needs.prepare.outputs.tag \}\}/u);
  assert.doesNotMatch(signedJob, /store-preflight|AZURE_CLIENT_SECRET|ADMIN_READ/u);
  assert.match(workflow, /Windows downloads are not Authenticode-signed/u);
  assert.match(metadata, /AzureCliCredential-only authentication/u);
  assert.doesNotMatch(metadata, /^\s*"AzureCliCredential"\s*$/mu);
  assert.doesNotMatch(metadata, /ClientSecretCredential|AZURE_CLIENT_SECRET/u);

  const build = builder.indexOf('"build", "--no-bundle"');
  const sign = builder.indexOf("foreach ($file in $preBundleOwned)");
  const bundle = builder.indexOf('"bundle", "--config"');
  const updater = builder.indexOf('"signer", "sign", $installer');
  const inventory = builder.indexOf("-Phase final");
  assert.ok(build >= 0 && build < sign && sign < bundle && bundle < updater && updater < inventory);
  assert.match(signer, /\/tr "http:\/\/timestamp\.acs\.microsoft\.com\/" \/td SHA256/u);
  assert.match(signer, /Refusing to replace an existing unexpected signature/u);
  assert.doesNotMatch(signer, /\bexit\s+0\b/u);
  assert.match(inventoryWriter, /has invalid Authenticode status/u);
  assert.match(builder, /Byte-tampered installer unexpectedly passed/u);
});

test("limits Store receipts to signed offline installers with preserved Microsoft WebView2 evidence", () => {
  const listing = validateWindowsStoreListing(json("docs/store/windows-listing.v1.json"));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "batcave-store-preflight-"));
  try {
    const tag = "v9.9.9-rc.1";
    const name = "BatCave.Monitor_9.9.9-rc.1_x64-setup.exe";
    const installer = path.join(root, name);
    const bytes = Buffer.from("signed installer fixture");
    fs.writeFileSync(installer, bytes);
    const digest = `sha256:${crypto.createHash("sha256").update(bytes).digest("hex")}`;
    const inventory = {
      source_sha: sourceSha,
      profile: "production",
      phase: "final",
      files: [
        {
          name,
          sha256: digest,
          disposition: "generated_signed",
          publisher_subject: "CN=Albert Najjar",
          certificate_sha256: `sha256:${"a".repeat(64)}`,
          rfc3161_timestamp_utc: "2026-07-19T18:00:00Z",
        },
      ],
    };
    const preflight = () => buildWindowsStorePreflightReceipt(listing, tag, installer, inventory);
    assert.throws(preflight, /offline WebView2 installer/u);
    const webView = {
      name: "MicrosoftEdgeWebView2RuntimeInstaller.exe",
      disposition: "upstream_preserved",
      sha256: `sha256:${"b".repeat(64)}`,
      original_sha256: null,
      publisher_subject: "CN=Microsoft Corporation",
      certificate_sha256: `sha256:${"c".repeat(64)}`,
      rfc3161_timestamp_utc: "2026-07-19T18:00:00Z",
      timestamp_certificate_sha256: `sha256:${"d".repeat(64)}`,
      authenticode_status: "valid",
    };
    for (const invalid of [
      { name: webViewException.name },
      { disposition: "batcave_signed" },
      { publisher_subject: "CN=Microsoft Corporation Other" },
      { authenticode_status: "not_signed" },
      { sha256: null },
    ]) {
      inventory.files.push({ ...webView, ...invalid });
      assert.throws(preflight, /offline WebView2 installer/u);
      inventory.files.pop();
    }
    inventory.files.push(webView, { ...webView, name: webViewException.name });
    assert.throws(preflight, /offline WebView2 installer/u);
    inventory.files.pop();
    const receipt = preflight();
    assert.equal(
      receipt.package.url,
      `https://github.com/TheGreenCedar/BatCave/releases/download/v9.9.9-rc.1/${name}`,
    );
    assert.equal(receipt.package.silent_parameters, "/S");
    assert.equal(receipt.limitation, "native_clean_machine_silent_install_pending");

    fs.appendFileSync(installer, "tamper");
    assert.throws(
      () => buildWindowsStorePreflightReceipt(listing, tag, installer, inventory),
      /does not match its final Authenticode inventory/u,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("rejects mutable Store URLs and silent-install drift", () => {
  const listing = json("docs/store/windows-listing.v1.json");
  listing.distribution.versioned_url_template =
    "https://github.com/TheGreenCedar/BatCave/releases/latest/download/setup.exe";
  assert.throws(() => validateWindowsStoreListing(listing), /versioned URL template/u);

  const silent = json("docs/store/windows-listing.v1.json");
  silent.distribution.silent_parameters = "/quiet";
  assert.throws(() => validateWindowsStoreListing(silent), /must be \/S/u);
});
