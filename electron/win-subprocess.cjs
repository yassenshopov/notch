const CREATE_NO_WINDOW = 0x08000000

/** Options for child_process calls that must not flash a console on Windows. */
function hiddenExecOptions(overrides = {}) {
  const opts = {
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    ...overrides,
  }
  if (process.platform === "win32") {
    const base = typeof opts.creationFlags === "number" ? opts.creationFlags : 0
    opts.creationFlags = base | CREATE_NO_WINDOW
  }
  return opts
}

/** Prefix args for powershell.exe (before -EncodedCommand or -File). */
const POWERSHELL_HIDDEN_PREFIX = [
  "-NoProfile",
  "-NonInteractive",
  "-WindowStyle",
  "Hidden",
  "-ExecutionPolicy",
  "Bypass",
]

module.exports = { hiddenExecOptions, POWERSHELL_HIDDEN_PREFIX, CREATE_NO_WINDOW }