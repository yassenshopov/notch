# Manual run (same path as Task Scheduler). Prefer: wscript //B scripts\spotify-listen-backfill.vbs
$ErrorActionPreference = "Stop"
$vbs = Join-Path $PSScriptRoot "spotify-listen-backfill.vbs"
$wscript = Join-Path $env:SystemRoot "System32\wscript.exe"
if (-not (Test-Path $vbs)) {
  Write-Error "Missing $vbs"
  exit 1
}
& $wscript //B //Nologo $vbs
exit $LASTEXITCODE