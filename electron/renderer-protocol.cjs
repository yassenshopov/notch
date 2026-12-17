const fs = require("fs")
const path = require("path")
const { protocol, net } = require("electron")
const { pathToFileURL } = require("url")

const DIST_DIR = path.join(__dirname, "..", "dist")

/**
 * Serve Vite build from a privileged custom scheme (stable origin for Clerk).
 * @param {string} scheme e.g. "notch" from createClerkBridge renderer.scheme
 */
function registerPackagedRendererProtocol(scheme) {
  const distRoot = path.resolve(DIST_DIR)
  protocol.handle(scheme, (request) => {
    const url = new URL(request.url)
    let pathname = decodeURIComponent(url.pathname)
    if (pathname === "/" || pathname === "") pathname = "/index.html"
    if (pathname.endsWith("/")) pathname = `${pathname}index.html`
    if (pathname.startsWith("/")) pathname = pathname.slice(1)

    const filePath = path.resolve(distRoot, pathname)
    if (filePath !== distRoot && !filePath.startsWith(`${distRoot}${path.sep}`)) {
      return new Response("Forbidden", { status: 403 })
    }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      const fallback = path.join(distRoot, "index.html")
      if (fs.existsSync(fallback)) {
        return net.fetch(pathToFileURL(fallback).href)
      }
      return new Response("Not found", { status: 404 })
    }
    return net.fetch(pathToFileURL(filePath).href)
  })
}

/**
 * @param {string} origin e.g. notch://app
 * @param {{ query?: Record<string, string>, hash?: string }} [opts]
 */
function packagedRendererUrl(origin, opts = {}) {
  const url = new URL(`${origin}/index.html`)
  for (const [key, value] of Object.entries(opts.query ?? {})) {
    url.searchParams.set(key, value)
  }
  const hash = opts.hash?.trim()
  if (hash) url.hash = hash.startsWith("#") ? hash : `#${hash}`
  return url.href
}

module.exports = {
  registerPackagedRendererProtocol,
  packagedRendererUrl,
  DIST_DIR,
}