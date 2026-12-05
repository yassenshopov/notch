/**
 * Copy Notch Postgres rows from SOURCE_DATABASE_URL → DATABASE_URL in .env.
 * Usage: SOURCE_DATABASE_URL=postgresql://... node scripts/migrate-supabase-db.mjs
 */
import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import dotenv from "dotenv"
import pg from "pg"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
dotenv.config({ path: path.join(root, ".env"), override: true })

const sourceUrl = (
  process.env.SOURCE_DATABASE_URL ||
  process.env.OLD_DATABASE_URL ||
  ""
).trim()
const destUrl = (
  process.env.DATABASE_URL || process.env.SUPABASE_DATABASE_URL || ""
).trim()

if (!sourceUrl || !destUrl) {
  console.error("Set SOURCE_DATABASE_URL and DATABASE_URL in .env")
  process.exit(1)
}
if (sourceUrl === destUrl) {
  console.error("SOURCE and DEST must differ")
  process.exit(1)
}

function pool(connectionString, max = 3) {
  return new pg.Pool({
    connectionString,
    ssl: { rejectUnauthorized: false },
    max,
    connectionTimeoutMillis: 30000,
  })
}

const COPY_SPECS = [
  {
    table: "app_kv_snapshots",
    cols: ["namespace", "kind", "payload", "synced_at", "updated_at"],
    conflict: "(namespace, kind)",
    update: ["payload", "synced_at", "updated_at"],
  },
  {
    table: "strava_athlete_sync",
    cols: ["athlete_id", "synced_at", "updated_at"],
    conflict: "(athlete_id)",
    update: ["synced_at", "updated_at"],
  },
  {
    table: "strava_activities",
    cols: ["athlete_id", "activity_id", "payload", "start_date", "updated_at"],
    conflict: "(athlete_id, activity_id)",
    update: ["payload", "start_date", "updated_at"],
  },
  {
    table: "strava_heatmap_cache",
    cols: ["athlete_id", "payload", "updated_at"],
    conflict: "(athlete_id)",
    update: ["payload", "updated_at"],
  },
  {
    table: "strava_status_snapshot",
    cols: ["athlete_id", "payload", "synced_at", "updated_at"],
    conflict: "(athlete_id)",
    update: ["payload", "synced_at", "updated_at"],
  },
  {
    table: "github_account_sync",
    cols: ["login", "synced_at", "updated_at"],
    conflict: "(login)",
    update: ["synced_at", "updated_at"],
  },
  {
    table: "github_snapshots",
    cols: ["login", "kind", "payload", "synced_at", "updated_at"],
    conflict: "(login, kind)",
    update: ["payload", "synced_at", "updated_at"],
  },
  {
    table: "car_vehicle_trips",
    cols: ["clerk_user_id", "vehicle_id", "trip_id", "payload", "started_at", "updated_at"],
    conflict: "(clerk_user_id, vehicle_id, trip_id)",
    update: ["payload", "started_at", "updated_at"],
  },
  {
    table: "car_obd_sessions",
    cols: ["vehicle_id", "session_id", "payload", "captured_at", "updated_at"],
    conflict: "(vehicle_id, session_id)",
    update: ["payload", "captured_at", "updated_at"],
  },
]

async function tableExists(client, name) {
  const r = await client.query(
    `SELECT to_regclass($1) AS reg`,
    [`public.${name}`],
  )
  return Boolean(r.rows[0]?.reg)
}

async function copyTable(src, dest, spec) {
  const srcHas = await tableExists(src, spec.table)
  const destHas = await tableExists(dest, spec.table)
  if (!srcHas) return { table: spec.table, skipped: "missing_source" }
  if (!destHas) return { table: spec.table, skipped: "missing_dest" }

  const { rows } = await src.query(`SELECT * FROM ${spec.table}`)
  if (!rows.length) return { table: spec.table, copied: 0 }

  const colList = spec.cols.join(", ")
  const placeholders = spec.cols.map((_, i) => `$${i + 1}`).join(", ")
  const setClause = spec.update
    .map((c) => `${c} = EXCLUDED.${c}`)
    .join(", ")
  const sql = `INSERT INTO ${spec.table} (${colList}) VALUES (${placeholders})
    ON CONFLICT ${spec.conflict} DO UPDATE SET ${setClause}`

  let copied = 0
  for (const row of rows) {
    const values = spec.cols.map((c) => {
      const v = row[c]
      if (c === "payload" && v !== null && typeof v === "object") {
        return JSON.stringify(v)
      }
      return v
    })
    await dest.query(sql, values)
    copied++
  }
  return { table: spec.table, copied }
}

async function copySpotifyStreams(src, dest) {
  if (!(await tableExists(src, "spotify_streams"))) {
    return { table: "spotify_streams", skipped: "missing_source" }
  }
  const countRes = await src.query(`SELECT count(*)::int AS n FROM spotify_streams`)
  const total = countRes.rows[0]?.n ?? 0
  if (total === 0) return { table: "spotify_streams", copied: 0 }

  const pageSize = 400
  let copied = 0
  let lastId = 0
  while (true) {
    const { rows } = await src.query(
      `SELECT * FROM spotify_streams WHERE id > $1 ORDER BY id LIMIT $2`,
      [lastId, pageSize],
    )
    if (!rows.length) break

    const cols = Object.keys(rows[0])
    const colList = cols.join(", ")
  const rowPh = cols.length
    const valueGroups = []
    const params = []
    for (let r = 0; r < rows.length; r++) {
      const base = r * rowPh
      valueGroups.push(
        `(${cols.map((_, ci) => `$${base + ci + 1}`).join(", ")})`,
      )
      for (const c of cols) params.push(rows[r][c])
    }
    await dest.query(
      `INSERT INTO spotify_streams (${colList}) VALUES ${valueGroups.join(", ")}
       ON CONFLICT (row_hash) DO NOTHING`,
      params,
    )
    copied += rows.length
    lastId = rows[rows.length - 1].id
    if (rows.length < pageSize) break
    process.stdout.write(`\rspotify_streams ${copied}/${total}`)
  }
  if (total) process.stdout.write("\n")
  return { table: "spotify_streams", copied, total }
}

const source = pool(sourceUrl, 2)
const dest = pool(destUrl, 4)
const srcClient = await source.connect()
const destClient = await dest.connect()

try {
  const results = []
  for (const spec of COPY_SPECS) {
    results.push(await copyTable(srcClient, destClient, spec))
  }
  results.push(await copySpotifyStreams(srcClient, destClient))
  console.log(JSON.stringify({ ok: true, results }, null, 2))
} catch (err) {
  console.error(JSON.stringify({ ok: false, error: String(err.message || err) }))
  process.exitCode = 1
} finally {
  srcClient.release()
  destClient.release()
  await source.end()
  await dest.end()
}