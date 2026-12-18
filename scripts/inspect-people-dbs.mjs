import dotenv from "dotenv"
import pg from "pg"
import path from "path"
import { fileURLToPath } from "url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const lifeRoot = path.resolve(root, "..", "life-app")

dotenv.config({ path: path.join(lifeRoot, ".env") })
const lifeUrl = (process.env.DATABASE_URL || "").replace(/^"|"$/g, "")

dotenv.config({ path: path.join(root, ".env"), override: true })
const notchUrl =
  process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || ""

async function inspect(url, label) {
  const client = new pg.Client({
    connectionString: url,
    ssl: { rejectUnauthorized: false },
  })
  await client.connect()
  const cols = await client.query(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position`,
    [label === "life" ? "people" : "notch_people"],
  )
  console.log(`\n=== ${label} ===`)
  console.log("columns:", cols.rows.map((r) => r.column_name).join(", "))
  if (label === "life") {
    const cnt = await client.query("SELECT COUNT(*)::int AS n FROM people")
    console.log("people count:", cnt.rows[0].n)
    const sample = await client.query(
      "SELECT user_id, name, image_url IS NOT NULL AS has_img FROM people LIMIT 3",
    )
    console.log("sample:", sample.rows)
    const ep = await client.query("SELECT COUNT(*)::int AS n FROM event_people")
    console.log("event_people count:", ep.rows[0].n)
  } else {
    const cnt = await client.query("SELECT COUNT(*)::int AS n FROM notch_people")
    console.log("notch_people count:", cnt.rows[0].n)
    const kv = await client.query(
      `SELECT DISTINCT clerk_user_id FROM app_kv_snapshots
       WHERE clerk_user_id IS NOT NULL AND clerk_user_id <> '' LIMIT 5`,
    )
    console.log("clerk_user_id from kv:", kv.rows)
  }
  await client.end()
}

if (!lifeUrl) throw new Error("life-app DATABASE_URL missing")
if (!notchUrl) throw new Error("notch DATABASE_URL missing")

await inspect(lifeUrl, "life")
await inspect(notchUrl, "notch")