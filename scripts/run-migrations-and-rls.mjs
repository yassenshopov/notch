import fs from "fs"
import path from "path"
import { fileURLToPath, pathToFileURL } from "url"
import dotenv from "dotenv"
import pg from "pg"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
dotenv.config({ path: path.join(root, ".env") })

const dbUrl =
  process.env.DATABASE_URL_UNPOOLED?.trim() ||
  process.env.SUPABASE_DATABASE_URL_UNPOOLED?.trim() ||
  process.env.DATABASE_URL?.trim() ||
  process.env.SUPABASE_DATABASE_URL?.trim()

if (!dbUrl) {
  console.error("DATABASE_URL missing in .env")
  process.exit(1)
}

const db = await import(pathToFileURL(path.join(root, "electron", "db.cjs")).href)
const init = await db.init()
const rows = await db.getSql()`SELECT version FROM schema_migrations ORDER BY version`
const versions = (rows || []).map((r) => Number(r.version))

const cols = await db.getSql()`
  SELECT column_name
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'car_vehicle_trips'
  ORDER BY ordinal_position
`

console.log("Migrations:", { init, versions, hasV9: versions.includes(9) })
console.log("car_vehicle_trips columns:", cols?.map((c) => c.column_name))

const rlsPath = path.join(root, "docs", "supabase-clerk-rls.sql")
const rlsSql = fs.readFileSync(rlsPath, "utf8")

const client = new pg.Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } })
await client.connect()
try {
  await client.query(rlsSql)
  console.log("RLS: applied docs/supabase-clerk-rls.sql")

  const policies = await client.query(`
    SELECT tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('app_kv_snapshots', 'car_vehicle_trips')
    ORDER BY tablename, policyname
  `)
  console.log(
    "Policies:",
    policies.rows.map((r) => `${r.tablename}.${r.policyname}`),
  )
} finally {
  await client.end()
}