' Headless Task Scheduler entry — no PowerShell/cmd window (style 0).
Option Explicit

Dim sh, fso, scriptDir, root, electron, syncScript, cmd, exitCode

Set sh = CreateObject("Wscript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
root = fso.GetParentFolderName(scriptDir)
electron = root & "\node_modules\electron\dist\electron.exe"
syncScript = root & "\scripts\sync-spotify-db.cjs"

If Not fso.FileExists(electron) Then
  WScript.Quit 1
End If

sh.CurrentDirectory = root
cmd = """" & electron & """ """ & syncScript & """ --scheduled"
exitCode = sh.Run(cmd, 0, True)
WScript.Quit exitCode