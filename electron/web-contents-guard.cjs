const { shell } = require("electron")
const { isHttpUrl } = require("./http-url.cjs")

/**
 * Block in-window navigation; open http(s) externally.
 * @param {import("electron").WebContents} contents
 */
function hardenWebContents(contents) {
  if (!contents || contents.isDestroyed()) return

  contents.on("will-navigate", (event, url) => {
    event.preventDefault()
    if (isHttpUrl(url)) {
      void shell.openExternal(url)
    }
  })

  contents.setWindowOpenHandler(({ url }) => {
    if (isHttpUrl(url)) {
      void shell.openExternal(url)
    }
    return { action: "deny" }
  })
}

module.exports = { hardenWebContents }