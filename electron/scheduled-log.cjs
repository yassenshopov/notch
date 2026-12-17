const fs = require("fs")
const path = require("path")

function scheduledLogPath() {
  const base = process.env.LOCALAPPDATA
  if (!base) return null
  return path.join(base, "Notch", "logs", "spotify-backfill.log")
}

/** @param {string} message */
function appendScheduledLog(message) {
  const logPath = scheduledLogPath()
  if (!logPath) return
  try {
    fs.mkdirSync(path.dirname(logPath), { recursive: true })
    fs.appendFileSync(logPath, `${message}\n`, "utf8")
  } catch {
    // best-effort logging for Task Scheduler runs
  }
}

/** Route console to log file only (avoids AllocConsole flashes on Windows). */
function installScheduledStdio() {
  if (process.platform !== "win32") return
  const write = (tag, args) => {
    const text = args
      .map((a) => (typeof a === "string" ? a : JSON.stringify(a)))
      .join(" ")
    appendScheduledLog(`${tag} ${text}`)
  }
  console.log = (...args) => write("[log]", args)
  console.error = (...args) => write("[err]", args)
  console.warn = (...args) => write("[warn]", args)
}

module.exports = { appendScheduledLog, installScheduledStdio, scheduledLogPath }