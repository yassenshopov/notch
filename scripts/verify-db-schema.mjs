/**
 * Verify public schema has every table the Notch app expects.
 */
import path from "path"
import { fileURLToPath } from "url"
import dotenv from "dotenv"
import pg from "pg"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
dotenv.config({ path: path.join(root, ".env") })

const connectionString = (
  process.env.DATABASE_URL_UNPOOLED ||
  process.env.SUPABASE_DATABASE_URL_UNPOOLED ||
  process.env.DATABASE_URL ||
  process.env.SUPABASE_DATABASE_URL ||
  ""
).trim()

if (!connectionString) {
  console.error("DATABASE_URL missing in .env")
  process.exit(1)
}

const EXPECTED_TABLES = [
  "schema_migrations",
  "app_kv_snapshots",
  "strava_athlete_sync",
  "strava_activities",
  "strava_heatmap_cache",
  "strava_status_snapshot",
  "github_account_sync",
  "github_snapshots",
  "spotify_import_runs",
  "spotify_streams",
  "car_vehicle_trips",
  "car_obd_sessions",
  "notch_people",
  "notch_event_people",
  "notch_sleep_sessions",
]

const RLS_TABLES = [
  "app_kv_snapshots",
  "car_vehicle_trips",
  "notch_people",
  "notch_event_people",
  "notch_sleep_sessions",
]

const client = new pg.Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
})

await client.connect()
try {
  const migrations = await client.query(
    "SELECT version FROM schema_migrations ORDER BY version",
  )
  const versions = migrations.rows.map((r) => Number(r.version))
  console.log("schema_migrations:", versions.join(", "))

  const tables = await client.query(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = 'public' AND table_name = ANY($1::text[])
     ORDER BY table_name`,
    [EXPECTED_TABLES],
  )
  const found = new Set(tables.rows.map((r) => r.table_name))
  const missing = EXPECTED_TABLES.filter((t) => !found.has(t))
  if (missing.length) {
    console.error("MISSING tables:", missing.join(", "))
    process.exit(1)
  }
  console.log("Tables: all", EXPECTED_TABLES.length, "present")

  const policies = await client.query(
    `SELECT tablename, count(*)::int AS policies
     FROM pg_policies
     WHERE schemaname = 'public' AND tablename = ANY($1::text[])
     GROUP BY tablename
     ORDER BY tablename`,
    [RLS_TABLES],
  )
  console.log(
    "RLS:",
    policies.rows.map((r) => `${r.tablename} (${r.policies})`).join(", "),
  )
  const withoutRls = RLS_TABLES.filter((t) => !policies.rows.some((r) => r.tablename === t))
  if (withoutRls.length) {
    console.error("MISSING RLS policies on:", withoutRls.join(", "))
    process.exit(1)
  }

  const bucket = await client.query(
    `SELECT id, public FROM storage.buckets WHERE id = 'people-images'`,
  )
  console.log("Storage bucket people-images:", bucket.rows[0] ? "ok" : "MISSING")

  console.log("OK — database matches app expectations")
} finally {
  await client.end()
}