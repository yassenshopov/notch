import dotenv from "dotenv"
import pg from "pg"
import path from "path"
import { fileURLToPath } from "url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
dotenv.config({ path: path.join(root, ".env") })
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL

const client = new pg.Client({
  connectionString: url,
  ssl: { rejectUnauthorized: false },
})
await client.connect()
const cols = await client.query(
  `SELECT column_name FROM information_schema.columns
   WHERE table_schema='public' AND table_name='notch_people' ORDER BY ordinal_position`,
)
console.log("cols:", cols.rows.map((r) => r.column_name).join(", "))
const rows = await client.query(
  `SELECT id, name, life_app_person_id, image_url IS NOT NULL AS has_img
   FROM notch_people ORDER BY name`,
)
console.log("people:", rows.rows)
await client.end()