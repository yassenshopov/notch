const path = require("path")

const scheduled = process.argv.includes("--scheduled")
if (scheduled) {
  require("../electron/scheduled-log.cjs").installScheduledStdio()
}

require("dotenv").config({ path: path.join(__dirname, "../.env") })
require("../electron/process-guards.cjs")

const { app } = require("electron")
require("../electron/process-guards.cjs").hardenAgainstElectronDialog()
const { alignNotchUserData } = require("../electron/notch-user-data.cjs")
alignNotchUserData()

const db = require("../electron/db.cjs")
const spotify = require("../electron/spotify.cjs")
const liveIngest = require("../electron/spotify-live-ingest.cjs")
const library = require("../electron/spotify-library.cjs")
const { appendScheduledLog } = require("../electron/scheduled-log.cjs")
const { shouldSkipScheduledSpotifySync } = require("../electron/scheduled-guards.cjs")

if (scheduled && shouldSkipScheduledSpotifySync()) {
  appendScheduledLog(`=== ${new Date().toISOString()} skipped (Notch already running)`)
  process.exit(0)
}

if (scheduled) {
  appendScheduledLog(`=== ${new Date().toISOString()} started`)
}

app.whenReady().then(async () => {
  await db.init()

  const userData = app.getPath("userData")
  const out = {
    at: new Date().toISOString(),
    userData,
    configured: spotify.isConfigured(),
    connected: spotify.isConnected(),
    database: db.isConfigured(),
  }

  if (!out.configured) {
    console.log(JSON.stringify({ ...out, ok: false, error: "spotify_not_configured" }, null, 2))
    app.exit(1)
    return
  }

  if (!out.connected) {
    console.log(JSON.stringify({ ...out, ok: false, error: "spotify_not_connected" }, null, 2))
    app.exit(1)
    return
  }

  if (!out.database) {
    console.log(JSON.stringify({ ...out, ok: false, error: "database_not_configured" }, null, 2))
    app.exit(1)
    return
  }

  out.liveIngest = await liveIngest.ingestRecentlyPlayed(50)
  out.library = await library.libraryStatus()

  console.log(JSON.stringify({ ...out, ok: true }, null, 2))
  app.exit(out.liveIngest?.ok === false ? 1 : 0)
})