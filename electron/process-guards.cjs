/** Keep Notch running without Windows "main process" error dialogs on recoverable faults. */
function formatReason(reason) {
  if (reason instanceof Error) return reason.stack || reason.message
  if (typeof reason === "object" && reason !== null) {
    try {
      return JSON.stringify(reason)
    } catch {
      return String(reason)
    }
  }
  return String(reason)
}

const RECOVERABLE_DB =
  /connection terminated unexpectedly|connection closed|ECONNRESET|socket hang up|WebSocket is closed/i

function isRecoverableDbNoise(reason) {
  const text =
    reason instanceof Error
      ? reason.message
      : typeof reason === "string"
        ? reason
        : formatReason(reason)
  return RECOVERABLE_DB.test(text)
}

const strictInDev =
  process.env.ELECTRON_DEV === "1" ||
  process.env.ELECTRON_DEV === "true" ||
  process.env.NODE_ENV === "development"

function onUncaughtException(err) {
  if (isRecoverableDbNoise(err)) {
    console.error("[notch] swallowed recoverable db error:", err.message)
    return
  }
  console.error("[notch] uncaughtException:", formatReason(err))
  if (strictInDev) {
    process.exit(1)
  }
}

function onUnhandledRejection(reason) {
  if (isRecoverableDbNoise(reason)) {
    console.error("[notch] swallowed recoverable db rejection:", formatReason(reason))
    return
  }
  console.error("[notch] unhandledRejection:", formatReason(reason))
  if (strictInDev) {
    process.exit(1)
  }
}

function installProcessGuards() {
  if (installProcessGuards.installed) return
  installProcessGuards.installed = true

  process.prependListener("uncaughtException", onUncaughtException)
  process.prependListener("unhandledRejection", onUnhandledRejection)
}
installProcessGuards.installed = false

/** Call after `require("electron")` so only our handlers run (no error dialog). */
function hardenAgainstElectronDialog() {
  process.removeAllListeners("uncaughtException")
  process.removeAllListeners("unhandledRejection")
  process.on("uncaughtException", onUncaughtException)
  process.on("unhandledRejection", onUnhandledRejection)
}

installProcessGuards()

module.exports = { installProcessGuards, hardenAgainstElectronDialog }