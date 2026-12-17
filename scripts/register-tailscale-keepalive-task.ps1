# Register logon task (Admin once).
#Requires -RunAsAdministrator
$root = Resolve-Path (Join-Path $PSScriptRoot "..")
$launcher = Join-Path $PSScriptRoot "tailscale-windows-keepalive.vbs"
$wscript = Join-Path $env:SystemRoot "System32\wscript.exe"

$action = New-ScheduledTaskAction `
  -Execute $wscript `
  -Argument "//B //Nologo `"$launcher`"" `
  -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName "Notch-Tailscale-Keepalive" -Action $action -Trigger $trigger `
  -Settings $settings -Description "Recover Tailscale when stuck in NoState (accept-dns=false)" -Force
Write-Host "Registered Notch-Tailscale-Keepalive (runs at logon)"
