[CmdletBinding()]
param(
    [Parameter(Mandatory = $true, Position = 0)]
    [string]$Path
)

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

if ($env:BATCAVE_WINDOWS_SIGNING_PROFILE -cne "production") {
    throw "Tauri's custom Windows signer is release-only and requires the production signing profile."
}

$required = @(
    "BATCAVE_ARTIFACT_SIGNING_DLIB",
    "BATCAVE_ARTIFACT_SIGNING_METADATA",
    "BATCAVE_SIGNTOOL_PATH"
)
foreach ($name in $required) {
    $value = [Environment]::GetEnvironmentVariable($name)
    if ([string]::IsNullOrWhiteSpace($value) -or -not (Test-Path -LiteralPath $value -PathType Leaf)) {
        throw "Required release signing input $name is missing."
    }
}

$target = [System.IO.Path]::GetFullPath($Path)
if (-not (Test-Path -LiteralPath $target -PathType Leaf)) {
    throw "Tauri requested signing for a missing file: $target"
}

# Tauri passes the NSIS 3.13 plugins and nsis_tauri_utils 0.6.1 through this hook.
# Preserve upstream bytes and never apply the BatCave publisher signature to a DLL.
$plugins = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot "../target/release/nsis/x64/Plugins/x86-unicode"))
$inPlugins = [IO.Path]::GetDirectoryName($target) -ieq $plugins
if ($inPlugins -or [IO.Path]::GetExtension($target) -ieq ".dll") {
    $pins = Get-Content -LiteralPath (Join-Path $PSScriptRoot "../../../../scripts/windows-signing/nsis-plugins.json") -Raw |
        ConvertFrom-Json -AsHashtable
    $name = [IO.Path]::GetFileName($target)
    if (-not $inPlugins -or -not $pins.ContainsKey($name) -or
        (Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -ine $pins[$name]) {
        throw "Unrecognized NSIS plugin path or SHA-256: $target"
    }
    Write-Host "Preserved pinned NSIS plugin $name."
    return
}

$existing = Get-AuthenticodeSignature -LiteralPath $target
if ($existing.Status -eq [System.Management.Automation.SignatureStatus]::Valid -and
    $existing.SignerCertificate.Subject -cmatch '^CN=Albert Najjar(?:,|$)' -and
    $null -ne $existing.TimeStamperCertificate) {
    Write-Host "Retained existing verified BatCave signature on $([System.IO.Path]::GetFileName($target))."
    return
}
if ($existing.Status -ne [System.Management.Automation.SignatureStatus]::NotSigned) {
    throw "Refusing to replace an existing unexpected signature on $target ($($existing.Status))."
}

& $env:BATCAVE_SIGNTOOL_PATH sign /v /fd SHA256 `
    /tr "http://timestamp.acs.microsoft.com/" /td SHA256 `
    /dlib $env:BATCAVE_ARTIFACT_SIGNING_DLIB `
    /dmdf $env:BATCAVE_ARTIFACT_SIGNING_METADATA `
    /d "BatCave Monitor" $target
if ($LASTEXITCODE -ne 0) {
    throw "Artifact Signing failed for $target with exit code $LASTEXITCODE."
}

$signed = Get-AuthenticodeSignature -LiteralPath $target
if ($signed.Status -ne [System.Management.Automation.SignatureStatus]::Valid -or
    $signed.SignerCertificate.Subject -cnotmatch '^CN=Albert Najjar(?:,|$)' -or
    $null -eq $signed.TimeStamperCertificate) {
    throw "Artifact Signing did not produce the required publisher and timestamp on $target."
}
