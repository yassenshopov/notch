# Headless Spotify recently-played → Postgres (for Task Scheduler, every 15 min).
$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $root

# Avoid spawning extra Electron instances while the Notch tray app is already running.
$electron = Get-Process -Name "electron" -ErrorAction SilentlyContinue
$notchExe = Get-Process -Name "Notch" -ErrorAction SilentlyContinue
if ($electron -or $notchExe) {
  exit 0
}

$logDir = Join-Path $env:LOCALAPPDATA "Notch\logs"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$logFile = Join-Path $logDir "spotify-backfill.log"

$stamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
"`n=== $stamp ===" | Out-File -FilePath $logFile -Append -Encoding utf8

try {
  & npm run sync:spotify-db 2>&1 | Tee-Object -FilePath $logFile -Append
  exit $LASTEXITCODE
} catch {
  $_ | Out-File -FilePath $logFile -Append -Encoding utf8
  exit 1
}