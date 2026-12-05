const fs = require("fs")
const path = require("path")
const { app } = require("electron")
const kv = require("./snapshot-kv.cjs")
const { sanitizeSettingsForDb } = require("./settings-db-sanitize.cjs")

const NS = "settings"
const KIND = "default"

function settingsPath() {
  return path.join(app.getPath("userData"), "settings.json")
}

function fileMtime() {
  try {
    return fs.statSync(settingsPath()).mtimeMs
  } catch {
    return 0
  }
}

async function pullFromDbIfNewer() {
  const row = await kv.readWithMeta(NS, KIND)
  if (!row?.payload || typeof row.payload !== "object") return false
  const dbAt = row.syncedAt ?? 0
  const fileAt = fileMtime()
  if (dbAt <= fileAt) return false
  fs.writeFileSync(settingsPath(), JSON.stringify(row.payload, null, 2), "utf8")
  return true
}

async function pushToDb(settings) {
  if (!settings || typeof settings !== "object") return
  await kv.write(NS, KIND, sanitizeSettingsForDb(settings))
}

async function bootstrap() {
  const row = await kv.readWithMeta(NS, KIND)
  let fileExists = false
  try {
    fileExists = fs.statSync(settingsPath()).isFile()
  } catch {
    fileExists = false
  }

  if (!fileExists && row?.payload) {
    fs.writeFileSync(settingsPath(), JSON.stringify(row.payload, null, 2), "utf8")
    return { source: "db" }
  }

  if (fileExists) {
    const pulled = await pullFromDbIfNewer()
    if (pulled) return { source: "db" }
    if (!row?.payload) {
      try {
        const file = JSON.parse(fs.readFileSync(settingsPath(), "utf8"))
        await pushToDb(file)
        return { source: "imported_file" }
      } catch {
        // ignore
      }
    }
  }

  return { source: "file" }
}

async function clearDb() {
  await kv.remove(NS, KIND)
}

module.exports = {
  bootstrap,
  pushToDb,
  pullFromDbIfNewer,
  clearDb,
}