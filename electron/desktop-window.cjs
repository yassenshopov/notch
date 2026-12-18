const path = require("path")
const { clerkRendererOrigin } = require("./clerk-electron.cjs")
const { packagedRendererUrl } = require("./renderer-protocol.cjs")
const { hardenWebContents } = require("./web-contents-guard.cjs")

/** @typedef {import('electron').BrowserWindow} BrowserWindow */

/**
 * @param {object} deps
 * @param {() => boolean} deps.isDev
 * @param {string} deps.preloadPath
 * @param {() => { window?: { width?: number; height?: number } }} deps.readSettings
 * @param {() => { query?: Record<string, string> }} [deps.distLoadOptions]
 * @param {() => boolean} [deps.allowDistFallback]
 */
function createDesktopWindowManager(deps) {
  const { isDev, preloadPath, readSettings, distLoadOptions, allowDistFallback } = deps
  /** @type {BrowserWindow | null} */
  let desktopWindow = null

  function desktopLoadUrl(panel) {
    const id = encodeURIComponent(String(panel || "weather"))
    if (isDev()) {
      return `http://127.0.0.1:5173/#/desktop/${id}`
    }
    const distIndex = path.join(path.dirname(preloadPath), "../dist/index.html")
    return `file://${distIndex.replace(/\\/g, "/")}#/desktop/${id}`
  }

  function openDesktopPanel(panel) {
    const panelId = String(panel || "weather")

    if (desktopWindow && !desktopWindow.isDestroyed()) {
      desktopWindow.webContents.send("desktop:navigate", panelId)
      if (desktopWindow.isMinimized()) desktopWindow.restore()
      desktopWindow.show()
      desktopWindow.focus()
      return { ok: true, reused: true }
    }

    const saved = readSettings()?.window ?? {}
    const width = Math.max(720, Number(saved.width) || 1100)
    const height = Math.max(480, Number(saved.height) || 720)

    const { BrowserWindow, screen } = require("electron")
    const display = screen.getPrimaryDisplay()
    const { width: sw, height: sh } = display.workAreaSize
    const x = Math.round(display.workArea.x + (sw - width) / 2)
    const y = Math.round(display.workArea.y + (sh - height) / 2)

    desktopWindow = new BrowserWindow({
      x,
      y,
      width,
      height,
      minWidth: 720,
      minHeight: 480,
      show: false,
      frame: true,
      autoHideMenuBar: true,
      backgroundColor: "#f7f7f5",
      title: "Notch",
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    })

    hardenWebContents(desktopWindow.webContents)

    desktopWindow.on("closed", () => {
      desktopWindow = null
    })

    desktopWindow.once("ready-to-show", () => {
      desktopWindow?.show()
    })

    const url = desktopLoadUrl(panelId)
    const distOpts = {
      hash: `/desktop/${panelId}`,
      query: distLoadOptions?.()?.query,
    }
    const packagedUrl = packagedRendererUrl(clerkRendererOrigin(), distOpts)
    if (isDev()) {
      desktopWindow.loadURL(url).catch((err) => {
        console.error("[notch] desktop window Vite load failed", err)
        if (allowDistFallback?.()) {
          desktopWindow?.loadURL(packagedUrl)
        }
      })
    } else {
      desktopWindow.loadURL(packagedUrl)
    }

    return { ok: true, reused: false }
  }

  return { openDesktopPanel }
}

module.exports = { createDesktopWindowManager }
