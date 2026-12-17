const { execFileSync } = require("child_process")
const { hiddenExecOptions } = require("./win-subprocess.cjs")

/** @param {string} imageName e.g. Notch.exe */
function tasklistHas(imageName) {
  if (process.platform !== "win32") return false
  try {
    const out = execFileSync(
      "tasklist",
      ["/FI", `IMAGENAME eq ${imageName}`, "/FO", "CSV", "/NH"],
      hiddenExecOptions({ encoding: "utf8", timeout: 12_000 }),
    )
    return out.toLowerCase().includes(imageName.toLowerCase())
  } catch {
    return false
  }
}

/** Skip scheduled Spotify sync when the tray app (or dev Electron) is already running. */
function shouldSkipScheduledSpotifySync() {
  return tasklistHas("Notch.exe") || tasklistHas("electron.exe")
}

module.exports = { shouldSkipScheduledSpotifySync, tasklistHas }