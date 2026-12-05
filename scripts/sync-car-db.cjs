const fs = require("fs")
const path = require("path")
require("dotenv").config({ path: path.join(__dirname, "../.env") })
require("../electron/process-guards.cjs")

const { app } = require("electron")
require("../electron/process-guards.cjs").hardenAgainstElectronDialog()
const { alignNotchUserData } = require("../electron/notch-user-data.cjs")
alignNotchUserData()

const db = require("../electron/db.cjs")
const car = require("../electron/car-persistence.cjs")

const vehicleId = process.argv[2] || "mazda6"
const outPath = path.join(__dirname, "../src/data/mobile-trips-db.json")

app
  .whenReady()
  .then(async () => {
    const dbInit = await db.init()
    console.info("[sync-car-db] database", dbInit)

    if (!db.isConfigured()) {
      console.error("DATABASE_URL not set")
      app.exit(1)
      return
    }

    const trips = await car.listVehicleTrips(vehicleId, { limit: 100 })
    const exportable = trips.map((t) => t.payload)
    fs.writeFileSync(outPath, JSON.stringify({ vehicleId, syncedAt: new Date().toISOString(), trips: exportable }, null, 2))
    console.log(JSON.stringify({ vehicleId, count: exportable.length, outPath }, null, 2))
    app.exit(0)
  })
  .catch((err) => {
    console.error(err)
    app.exit(1)
  })