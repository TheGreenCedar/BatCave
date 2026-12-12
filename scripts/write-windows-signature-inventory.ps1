[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet("inner", "final")]
    [string]$Phase,
    [Parameter(Mandatory = $true)]
    [string[]]$Path,
    [Parameter(Mandatory = $true)]
    [string]$OutputPath,
    [string]$GeneratedInstallerScript
)

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

if (-not $IsWindows) {
    throw "Windows signature inventory can only be produced on Windows."
}
if ($env:BATCAVE_WINDOWS_SIGNING_PROFILE -cne "production") {
    throw "Release signature inventory requires the production signing profile."
}
if ([string]::IsNullOrWhiteSpace($env:BATCAVE_SIGNTOOL_PATH) -or
    -not (Test-Path -LiteralPath $env:BATCAVE_SIGNTOOL_PATH -PathType Leaf)) {
    throw "BATCAVE_SIGNTOOL_PATH must identify the digest-pinned SignTool executable."
}

$contractPath = Join-Path $PSScriptRoot "windows-signing/artifact-signing-contract.v1.json"
$contract = Get-Content -LiteralPath $contractPath -Raw | ConvertFrom-Json

function Get-CertificateSha256([System.Security.Cryptography.X509Certificates.X509Certificate2]$Certificate) {
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        return ([Convert]::ToHexString($sha.ComputeHash($Certificate.RawData))).ToLowerInvariant()
    } finally {
        $sha.Dispose()
    }
}

function Resolve-NsisValue([string]$Value, [hashtable]$Defines) {
    $resolved = $Value
    for ($iteration = 0; $iteration -lt 8; $iteration++) {
        $match = [regex]::Match($resolved, '\$\{([A-Za-z0-9_]+)\}')
        if (-not $match.Success) { return $resolved }
        $key = $match.Groups[1].Value
        if (-not $Defines.ContainsKey($key)) {
            throw "Generated NSIS script contains an unresolved PE source macro: $key"
        }
        $resolved = $resolved.Replace($match.Value, [string]$Defines[$key])
    }
    throw "Generated NSIS script macro expansion exceeded the fixed bound."
}

function Get-GeneratedPeInputs([string]$ScriptPath) {
    $script = [System.IO.Path]::GetFullPath($ScriptPath)
    if (-not (Test-Path -LiteralPath $script -PathType Leaf)) {
        throw "Generated NSIS script is missing: $script"
    }
    $defines = @{}
    $lines = @(Get-Content -LiteralPath $script)
    # Tauri 2.13 puts the File instructions in this sibling include and the
    # source paths in installer.nsi. Verify the bytes the installer embeds.
    if ($lines -cnotcontains '!include "webview2.nsh"') {
        throw "Expected the WebView2 installer section."
    }
    $lines += Get-Content -LiteralPath (Join-Path (Split-Path -Parent $script) "webview2.nsh")
    foreach ($line in $lines) {
        $match = [regex]::Match($line, '^\s*!define\s+([A-Za-z0-9_]+)\s+"([^"]*)"\s*$')
        if (-not $match.Success) { continue }
        $key = $match.Groups[1].Value
        if ($defines.ContainsKey($key) -and $key -in @(
            "INSTALLWEBVIEW2MODE", "WEBVIEW2BOOTSTRAPPERPATH", "WEBVIEW2INSTALLERPATH"
        )) {
            throw "Duplicate generated NSIS definition for $key."
        }
        $defines[$key] = $match.Groups[2].Value
    }
    if ($defines["INSTALLWEBVIEW2MODE"] -cne "embedBootstrapper") {
        throw "Expected INSTALLWEBVIEW2MODE to be embedBootstrapper."
    }
    if ($defines["WEBVIEW2INSTALLERPATH"] -cne "") {
        throw "Expected WEBVIEW2INSTALLERPATH to be empty."
    }
    $bootstrapper = "MicrosoftEdgeWebview2Setup.exe"
    if ([string]::IsNullOrWhiteSpace($defines["WEBVIEW2BOOTSTRAPPERPATH"]) -or
        [System.IO.Path]::GetFileName($defines["WEBVIEW2BOOTSTRAPPERPATH"]) -cne $bootstrapper) {
        throw "Expected WEBVIEW2BOOTSTRAPPERPATH to identify $bootstrapper."
    }

    $inputs = [System.Collections.Generic.List[string]]::new()
    $embedded = @("batcave-monitor.exe", "batcave-collector-service.exe", $bootstrapper)
    foreach ($line in $lines) {
        if ($line -notmatch '^\s*File(?:\s|$)') { continue }
        if ($line -notmatch '^\s*File(?:\s+/a)?(?:\s+"/oname=([^"]+)")?\s+"([^"]+)"\s*$') {
            throw "Unexpected generated NSIS File instruction: $line"
        }
        $destination = $Matches[1]
        $sourceMacro = $Matches[2]
        # Tauri's inactive offline branch references the empty installer path.
        if ($sourceMacro -ceq '${WEBVIEW2INSTALLERPATH}') { continue }
        $source = Resolve-NsisValue $sourceMacro $defines
        $name = [System.IO.Path]::GetFileName($source)
        if ($name -notmatch '\.(exe|dll)$' -and $destination -notmatch '\.(exe|dll)$') { continue }
        $target = if ($name -ceq $bootstrapper) { '$TEMP\MicrosoftEdgeWebview2Setup.exe' } else { $name }
        if ($embedded -cnotcontains $name -or ($destination -and $destination -cne $target) -or
            ($name -ceq $bootstrapper -and ($sourceMacro -cne '${WEBVIEW2BOOTSTRAPPERPATH}' -or -not $destination))) {
            throw "Generated NSIS script contains an unexpected embedded PE: $line"
        }
        $embedded = @($embedded | Where-Object { $_ -cne $name })
        if (-not [System.IO.Path]::IsPathRooted($source)) {
            $source = Join-Path (Split-Path -Parent $script) $source
        }
        $inputs.Add([System.IO.Path]::GetFullPath($source))
    }
    if ($embedded.Count -ne 0) {
        throw "Generated NSIS script is missing expected PE inputs: $embedded"
    }
    return $inputs
}

function Get-Disposition([string]$Name) {
    if ($contract.batcave_owned_files -ccontains $Name) {
        return $(if ($Name -ceq "uninstall.exe") { "generated_signed" } else { "batcave_signed" })
    }
    if ($Name -cmatch '^BatCave\.Monitor_.+_x64-setup\.exe$') {
        return "generated_signed"
    }
    if ($contract.upstream_files -ccontains $Name) {
        return "upstream_preserved"
    }
    throw "Packaged PE is outside the signed-file allowlist: $Name"
}

function Test-ExpectedSubject([string]$Disposition, [string]$Subject) {
    if ($Disposition -in @("batcave_signed", "generated_signed")) {
        return $Subject -cmatch '^CN=Albert Najjar(?:,|$)'
    }
    foreach ($pattern in $contract.upstream_publishers) {
        if ($Subject -cmatch $pattern) { return $true }
    }
    return $false
}

$allPaths = [System.Collections.Generic.List[string]]::new()
foreach ($candidate in $Path) { $allPaths.Add([System.IO.Path]::GetFullPath($candidate)) }
if ($Phase -ceq "final" -and [string]::IsNullOrWhiteSpace($GeneratedInstallerScript)) {
    throw "Final signature inventory requires the generated NSIS script."
}
if (-not [string]::IsNullOrWhiteSpace($GeneratedInstallerScript)) {
    foreach ($candidate in (Get-GeneratedPeInputs $GeneratedInstallerScript)) {
        if (-not $allPaths.Contains($candidate)) { $allPaths.Add($candidate) }
    }
}

$records = [System.Collections.Generic.List[object]]::new()
$seenNames = @{}
foreach ($candidate in ($allPaths | Sort-Object)) {
    if (-not (Test-Path -LiteralPath $candidate -PathType Leaf)) {
        throw "Packaged PE is missing: $candidate"
    }
    # Match release staging names while verifying the original packaged path.
    $name = [System.IO.Path]::GetFileName($candidate)
    if ($name -cmatch '^BatCave Monitor_.+_x64-setup\.exe$') {
        $name = $name.Replace(' ', '.')
    }
    if ($seenNames.ContainsKey($name)) {
        $prior = $seenNames[$name]
        if ((Get-FileHash -LiteralPath $prior -Algorithm SHA256).Hash -cne
            (Get-FileHash -LiteralPath $candidate -Algorithm SHA256).Hash) {
            throw "Two packaged PE files share the name $name with different bytes."
        }
        continue
    }
    $seenNames[$name] = $candidate
    $disposition = Get-Disposition $name
    $signature = Get-AuthenticodeSignature -LiteralPath $candidate
    if ($signature.Status -ne [System.Management.Automation.SignatureStatus]::Valid) {
        throw "Packaged PE $name has invalid Authenticode status $($signature.Status)."
    }
    if ($null -eq $signature.SignerCertificate -or $null -eq $signature.TimeStamperCertificate) {
        throw "Packaged PE $name must have a signer and an RFC3161 timestamp."
    }
    if (-not (Test-ExpectedSubject $disposition $signature.SignerCertificate.Subject)) {
        throw "Packaged PE $name has unexpected publisher $($signature.SignerCertificate.Subject)."
    }

    $digest = (Get-FileHash -LiteralPath $candidate -Algorithm SHA256).Hash.ToLowerInvariant()
    $signaturePolicy = "pa_all"
    $verificationOutput = & $env:BATCAVE_SIGNTOOL_PATH verify /pa /all /v $candidate 2>&1
    $exception = $contract.upstream_primary_signature_exception
    if ($LASTEXITCODE -eq 1 -and $disposition -ceq "upstream_preserved" -and
        $name -ceq $exception.name -and $exception.signature_index -eq 0 -and
        $digest -ceq $exception.sha256) {
        # Limit primary-only verification to the pinned dual-signed Microsoft bootstrapper.
        Write-Warning "SignTool /all failed for pinned $name ($digest). Checking its primary signature."
        $signaturePolicy = "pa_primary_0"
        $verificationOutput = & $env:BATCAVE_SIGNTOOL_PATH verify /pa /ds "0" /v $candidate 2>&1
    }
    if ($LASTEXITCODE -ne 0) {
        throw "SignTool trust verification failed for $name with exit code $LASTEXITCODE.`n$($verificationOutput -join [Environment]::NewLine)"
    }
    $timestampMatch = $verificationOutput |
        Select-String -Pattern '^The signature is timestamped:\s*(.+)$' |
        Select-Object -First 1
    if ($null -eq $timestampMatch) {
        throw "SignTool did not report a verified timestamp for $name."
    }
    # SignTool prints local time without a zone, with space-padded single-digit days.
    $timestamp = [DateTimeOffset]::ParseExact(
        $timestampMatch.Matches[0].Groups[1].Value,
        "ddd MMM d HH:mm:ss yyyy",
        [Globalization.CultureInfo]::GetCultureInfo("en-US"),
        ([Globalization.DateTimeStyles]::AllowWhiteSpaces -bor [Globalization.DateTimeStyles]::AssumeLocal)
    ).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")

    if ((Get-FileHash -LiteralPath $candidate -Algorithm SHA256).Hash.ToLowerInvariant() -cne $digest) {
        throw "Packaged PE $name changed during SignTool verification."
    }
    $records.Add([ordered]@{
        name = $name
        sha256 = "sha256:$digest"
        disposition = $disposition
        original_sha256 = $null
        publisher_subject = $signature.SignerCertificate.Subject
        certificate_sha256 = "sha256:$(Get-CertificateSha256 $signature.SignerCertificate)"
        rfc3161_timestamp_utc = $timestamp
        timestamp_certificate_sha256 = "sha256:$(Get-CertificateSha256 $signature.TimeStamperCertificate)"
        authenticode_status = "valid"
        signtool_policy = $signaturePolicy
    })
}

$required = @($contract.batcave_owned_files | Where-Object { $_ -cne "uninstall.exe" })
if ($Phase -ceq "final") {
    $required += @("MicrosoftEdgeWebview2Setup.exe", "uninstall.exe")
    $installers = @($records.name | Where-Object { $_ -cmatch '^BatCave\.Monitor_.+_x64-setup\.exe$' })
    if ($installers.Count -ne 1) {
        throw "Final signature inventory requires exactly one versioned NSIS installer."
    }
    $required += $installers
}
if ($records.Count -ne $required.Count) {
    throw "$Phase signature inventory must contain exactly $($required.Count) files."
}
foreach ($name in $required) {
    if ($records.name -cnotcontains $name) {
        throw "$Phase signature inventory is missing required PE $name."
    }
}

$sourceSha = $env:BATCAVE_SOURCE_COMMIT_SHA
if ($sourceSha -cnotmatch '^[0-9a-f]{40}$') {
    throw "BATCAVE_SOURCE_COMMIT_SHA must be the exact release commit."
}
$inventory = [ordered]@{
    schema_version = 1
    profile = "production"
    phase = $Phase
    source_sha = $sourceSha
    publisher = [ordered]@{
        display_name = $contract.publisher.display_name
        required_subject = $contract.publisher.subject
    }
    timestamp = [ordered]@{
        protocol = $contract.timestamp.protocol
        url = $contract.timestamp.url
        digest = $contract.timestamp.digest
    }
    files = @($records | Sort-Object { $_.name })
}

$output = [System.IO.Path]::GetFullPath($OutputPath)
$parent = Split-Path -Parent $output
New-Item -ItemType Directory -Path $parent -Force | Out-Null
$inventory | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $output -Encoding utf8
Write-Host "Verified and recorded $($records.Count) $Phase Windows PE signatures."
