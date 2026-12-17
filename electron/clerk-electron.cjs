const path = require("path")
const { app } = require("electron")
const { createClerkBridge } = require("@clerk/electron")
const { storage } = require("@clerk/electron/storage")

const RENDERER_SCHEME = "notch"
const RENDERER_HOST = "app"

/** @type {ReturnType<typeof createClerkBridge> | null} */
let bridge = null

/**
 * Call before app.whenReady(). Registers Clerk IPC + optional custom scheme for OAuth.
 * @param {{ manageSingleInstanceLock?: boolean }} [options]
 */
function initClerkElectron(options = {}) {
  if (bridge) return bridge
  bridge = createClerkBridge({
    storage: storage({ name: "notch-clerk-tokens" }),
    renderer: { scheme: RENDERER_SCHEME, host: RENDERER_HOST },
    manageSingleInstanceLock: options.manageSingleInstanceLock,
    userAgent: "Notch/0.1.0",
  })
  registerNotchProtocolClient()
  return bridge
}

/**
 * Clerk calls setAsDefaultProtocolClient(scheme) only. On Windows dev that breaks OAuth:
 * the OS launches `electron.exe` with the callback as a bogus app path (`..\?__clerk_oauth_attempt=…`).
 * Re-register with the real app entry (Electron docs: defaultApp + argv[1]).
 */
function registerNotchProtocolClient() {
  const scheme = RENDERER_SCHEME
  if (process.platform === "win32" && !app.isPackaged) {
    const entry =
      process.argv[1] != null ? path.resolve(process.argv[1]) : path.resolve(process.cwd())
    app.setAsDefaultProtocolClient(scheme, process.execPath, [entry])
    return
  }
  app.setAsDefaultProtocolClient(scheme)
}

function clerkRendererOrigin() {
  return `${RENDERER_SCHEME}://${RENDERER_HOST}`
}

function cleanupClerkElectron() {
  bridge?.cleanup()
  bridge = null
}

module.exports = {
  initClerkElectron,
  cleanupClerkElectron,
  registerNotchProtocolClient,
  clerkRendererOrigin,
  RENDERER_SCHEME,
  RENDERER_HOST,
}