/**
 * Minimal HTTP ingest for Android → Postgres trip sync.
 * Deprecated: prefer Supabase + Clerk (see docs/android-car.md). Legacy LAN ingest only.
 *
 *   node scripts/car-sync-http.cjs
 */
const http = require("http")
const path = require("path")
require("dotenv").config({ path: path.join(__dirname, "../.env") })
require("../electron/process-guards.cjs")

const { app } = require("electron")
require("../electron/process-guards.cjs").hardenAgainstElectronDialog()
const { alignNotchUserData } = require("../electron/notch-user-data.cjs")
alignNotchUserData()

const db = require("../electron/db.cjs")
const car = require("../electron/car-persistence.cjs")

const port = Number(process.env.NOTCH_CAR_SYNC_PORT || 8791)
const bindHost = String(process.env.NOTCH_CAR_SYNC_BIND || "127.0.0.1").trim() || "127.0.0.1"
const syncToken = String(process.env.NOTCH_CAR_SYNC_TOKEN || "").trim()

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on("data", (c) => chunks.push(c))
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")))
    req.on("error", reject)
  })
}

app.whenReady().then(async () => {
  await db.init()
  if (!db.isConfigured()) {
    console.error("[car-sync-http] DATABASE_URL missing")
    app.exit(1)
    return
  }

  const server = http.createServer(async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*")
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS")
    res.setHeader(
      "Access-Control-Allow-Headers",
      syncToken ? "Content-Type, Authorization, X-Notch-Car-Token" : "Content-Type",
    )
    if (req.method === "OPTIONS") {
      res.writeHead(204)
      res.end()
      return
    }

    const url = req.url?.split("?")[0] || ""
    if (req.method === "POST" && url === "/trips") {
      if (syncToken) {
        const auth = req.headers.authorization || ""
        const headerToken = req.headers["x-notch-car-token"]
        const bearer = auth.startsWith("Bearer ") ? auth.slice(7).trim() : ""
        const provided = bearer || (typeof headerToken === "string" ? headerToken.trim() : "")
        if (provided !== syncToken) {
          res.writeHead(401, { "Content-Type": "application/json" })
          res.end(JSON.stringify({ ok: false, error: "unauthorized" }))
          return
        }
      }
      try {
        const raw = await readBody(req)
        const body = JSON.parse(raw)
        const vehicleId = body.vehicleId || "mazda6"
        const trip = body.trip
        if (!trip?.id) {
          res.writeHead(400, { "Content-Type": "application/json" })
          res.end(JSON.stringify({ ok: false, error: "trip.id required" }))
          return
        }
        const result = await car.upsertVehicleTrip(vehicleId, trip)
        res.writeHead(200, { "Content-Type": "application/json" })
        res.end(JSON.stringify({ ok: true, ...result }))
      } catch (err) {
        res.writeHead(500, { "Content-Type": "application/json" })
        res.end(JSON.stringify({ ok: false, error: err?.message || String(err) }))
      }
      return
    }

    if (req.method === "GET" && url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" })
      res.end(JSON.stringify({ ok: true, service: "notch-car-sync" }))
      return
    }

    res.writeHead(404)
    res.end()
  })

  server.listen(port, bindHost, () => {
    console.info(
      `[car-sync-http] listening on http://${bindHost}:${port} (POST /trips${syncToken ? ", token required" : ""})`,
    )
  })
})