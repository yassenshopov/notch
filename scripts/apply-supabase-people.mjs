/**
 * Apply docs/supabase-people.sql to the project database (DATABASE_URL_UNPOOLED or DATABASE_URL).
 */
import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import dotenv from "dotenv"
import pg from "pg"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
dotenv.config({ path: path.join(root, ".env"), override: true })

const connectionString = (
  process.env.DATABASE_URL_UNPOOLED ||
  process.env.SUPABASE_DATABASE_URL_UNPOOLED ||
  process.env.DATABASE_URL ||
  process.env.SUPABASE_DATABASE_URL ||
  ""
).trim()

if (!connectionString) {
  console.error("Set DATABASE_URL_UNPOOLED (or DATABASE_URL) in .env")
  process.exit(1)
}

const sqlPath = path.join(root, "docs", "supabase-people.sql")
const sql = fs.readFileSync(sqlPath, "utf8")

const client = new pg.Client({
  connectionString,
  ssl: { rejectUnauthorized: false },
})

await client.connect()
try {
  await client.query(sql)
  const tables = await client.query(`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name IN ('notch_people', 'notch_event_people')
    ORDER BY table_name
  `)
  const buckets = await client.query(
    `SELECT id, public FROM storage.buckets WHERE id = 'people-images'`,
  )
  console.log("OK — tables:", tables.rows.map((r) => r.table_name).join(", "))
  console.log("OK — bucket:", buckets.rows[0] ?? "(missing)")
} finally {
  await client.end()
}