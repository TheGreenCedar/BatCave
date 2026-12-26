[CmdletBinding()]
param([Parameter(Mandatory = $true)][string]$Destination)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$contract = Join-Path $PSScriptRoot 'windows-signing/artifact-signing-contract.v1.json'
$pin = (Get-Content -LiteralPath $contract -Raw | ConvertFrom-Json).upstream_primary_signature_exception
New-Item -ItemType Directory -Path $Destination -Force | Out-Null
$helper = Join-Path $Destination $pin.name
if (!(Test-Path -LiteralPath $helper)) {
    Invoke-WebRequest -Uri $pin.url -OutFile $helper -TimeoutSec 60
}
$hash = (Get-FileHash -LiteralPath $helper -Algorithm SHA256).Hash.ToLowerInvariant()
if ($hash -cne $pin.sha256 -or (Get-Item -LiteralPath $helper).Length -ne $pin.bytes) {
    throw "Unexpected WebView2 bootstrapper bytes ($hash)."
}
$signature = Get-AuthenticodeSignature -LiteralPath $helper
if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -cnotmatch '^CN=Microsoft Corporation,' -or !$signature.TimeStamperCertificate) {
    throw 'Expected a valid timestamped Microsoft signature.'
}
Write-Host "WebView2 SHA-256 $hash"
& $env:BATCAVE_SIGNTOOL_PATH verify /pa /all /v $helper
if ($LASTEXITCODE -eq 1 -and $pin.signature_index -eq 0) {
    Write-Warning 'The pinned Microsoft helper needs primary signature verification.'
    & $env:BATCAVE_SIGNTOOL_PATH verify /pa /ds 0 /tw /v $helper
}
if ($LASTEXITCODE -ne 0) { throw 'WebView2 trust verification failed.' }
