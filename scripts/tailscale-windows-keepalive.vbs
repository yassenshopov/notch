' Headless Task Scheduler entry for tailscale-windows-keepalive.ps1
Option Explicit

Dim sh, fso, scriptDir, ps1, cmd, exitCode

Set sh = CreateObject("Wscript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
ps1 = scriptDir & "\tailscale-windows-keepalive.ps1"

If Not fso.FileExists(ps1) Then
  WScript.Quit 0
End If

cmd = "powershell.exe -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File """ & ps1 & """"
exitCode = sh.Run(cmd, 0, True)
WScript.Quit exitCode