/**
 * Import People from life-app's Notion database → notch_people.
 * Merges with existing rows by notion_page_id or case-insensitive name (keeps your photos/links).
 *
 * Env (life-app .env): NOTION_API_KEY
 * Optional: NOTION_PEOPLE_DATABASE_ID
 * Notch .env: DATABASE_URL_UNPOOLED, NOTCH_CLERK_USER_ID (or inferred from app_kv_snapshots)
 */
import path from "path"
import { fileURLToPath } from "url"
import dotenv from "dotenv"
import pg from "pg"

const NOTION_VERSION = "2022-06-28"
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const lifeRoot = path.resolve(root, "..", "life-app")

dotenv.config({ path: path.join(lifeRoot, ".env") })
const notionKey = process.env.NOTION_API_KEY?.trim()
const notionDbOverride = process.env.NOTION_PEOPLE_DATABASE_ID?.trim()

dotenv.config({ path: path.join(root, ".env"), override: true })
const destUrl =
  process.env.DATABASE_URL_UNPOOLED ||
  process.env.SUPABASE_DATABASE_URL_UNPOOLED ||
  process.env.DATABASE_URL ||
  ""
const clerkOverride = process.env.NOTCH_CLERK_USER_ID?.trim()

/** Notion name → canonical notch_people.name (case-insensitive key) */
const NAME_ALIASES = new Map([["petar bozakov", "Peter Bozakov"]])

if (!notionKey) {
  console.error("NOTION_API_KEY missing (expected in life-app/.env)")
  process.exit(1)
}
if (!destUrl) {
  console.error("Notch DATABASE_URL_UNPOOLED missing")
  process.exit(1)
}

async function notion(pathname, body) {
  const res = await fetch(`https://api.notion.com/v1${pathname}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${notionKey}`,
      "Notion-Version": NOTION_VERSION,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    throw new Error(`Notion ${pathname} ${res.status}: ${await res.text()}`)
  }
  return res.json()
}

async function findPeopleDatabaseId() {
  if (notionDbOverride) return notionDbOverride
  const data = await notion("/search", {
    query: "People",
    filter: { property: "object", value: "database" },
    page_size: 20,
  })
  const hit = (data.results || []).find((db) => {
    const title = db.title?.map((t) => t.plain_text).join("") || ""
    return title.toLowerCase().includes("people")
  })
  if (!hit?.id) throw new Error("Could not find a Notion database titled People")
  return hit.id
}

function getPropertyValue(property, propertyType, propertyName) {
  if (!property) return null
  switch (propertyType) {
    case "title":
      return property.title?.[0]?.plain_text || ""
    case "rich_text":
      return property.rich_text?.[0]?.plain_text || ""
    case "select":
      return property.select?.name || null
    case "multi_select":
      return property.multi_select?.map((item) => item.name) || []
    case "date":
      return property.date?.start || null
    case "email":
      return property.email || null
    case "files":
      return property.files || []
    case "formula":
      return property.formula
    default:
      return null
  }
}

function getImageUrl(imageData) {
  if (!imageData?.length) return null
  const first = imageData[0]
  if (first.type === "external" && first.external?.url) return first.external.url
  if (first.type === "file" && first.file?.url) return first.file.url
  return null
}

function buildNotes(person) {
  const bits = []
  if (person.star_sign) bits.push(`Star sign: ${person.star_sign}`)
  if (person.origin?.length) bits.push(`Origin: ${person.origin.join(", ")}`)
  if (person.currently_at) bits.push(`Currently at: ${person.currently_at}`)
  if (person.contact_freq) bits.push(`Contact: ${person.contact_freq}`)
  if (person.tier) bits.push(`Tier: ${JSON.stringify(person.tier)}`)
  const text = bits.join("\n").trim()
  return text || null
}

async function loadNotionPeople(databaseId) {
  const meta = await fetch(`https://api.notion.com/v1/databases/${databaseId}`, {
    headers: {
      Authorization: `Bearer ${notionKey}`,
      "Notion-Version": NOTION_VERSION,
    },
  }).then((r) => r.json())

  const properties = meta.properties || {}
  const titleKey = Object.entries(properties).find(([, p]) => p.type === "title")?.[0]

  const pages = []
  let cursor
  do {
    const batch = await notion(`/databases/${databaseId}/query`, {
      page_size: 100,
      start_cursor: cursor,
    })
    pages.push(...(batch.results || []))
    cursor = batch.has_more ? batch.next_cursor : undefined
  } while (cursor)

  return pages.map((page) => {
    const pageProps = page.properties || {}
    const mapped = {
      notion_page_id: page.id,
      name: titleKey
        ? getPropertyValue(pageProps[titleKey], "title") || "Untitled"
        : "Untitled",
      nicknames: [],
      email: null,
      image_url: null,
      company: null,
      role: null,
      relationship: null,
      notes: null,
      birthday: null,
      occupation: null,
      star_sign: null,
      origin: null,
      currently_at: null,
      contact_freq: null,
      tier: null,
    }

    for (const [key, prop] of Object.entries(properties)) {
      const val = getPropertyValue(pageProps[key], prop.type, key)
      switch (key) {
        case "Name":
          mapped.name = val || mapped.name
          break
        case "Nicknames":
        case "Nickname":
          mapped.nicknames = Array.isArray(val) ? val : val ? [val] : []
          break
        case "Email":
          mapped.email = typeof val === "string" ? val : null
          break
        case "Image":
          mapped.image_url = getImageUrl(val)
          break
        case "Occupation":
          mapped.occupation = val
          mapped.role = val
          break
        case "Birth Date":
          mapped.birthday = val ? String(val).slice(0, 10) : null
          break
        case "From":
          mapped.origin = Array.isArray(val) ? val : val ? [val] : []
          break
        case "Star sign":
          mapped.star_sign = val
          break
        case "Currently at":
          mapped.currently_at = val
          break
        case "Contact Freq.":
          mapped.contact_freq = val
          break
        case "Tier":
          mapped.tier = val
          break
        default:
          break
      }
    }

    mapped.notes = buildNotes(mapped)
    return mapped
  })
}

const dest = new pg.Client({
  connectionString: destUrl,
  ssl: { rejectUnauthorized: false },
})
await dest.connect()

await dest.query(`
  ALTER TABLE public.notch_people ADD COLUMN IF NOT EXISTS notion_page_id text;
  CREATE UNIQUE INDEX IF NOT EXISTS idx_notch_people_notion_page
    ON public.notch_people (clerk_user_id, notion_page_id)
    WHERE notion_page_id IS NOT NULL;
`)

let clerkUserId = clerkOverride
if (!clerkUserId) {
  const kv = await dest.query(
    `SELECT clerk_user_id FROM app_kv_snapshots
     WHERE clerk_user_id IS NOT NULL AND clerk_user_id <> ''
     ORDER BY updated_at DESC NULLS LAST LIMIT 1`,
  )
  clerkUserId = kv.rows[0]?.clerk_user_id
}
if (!clerkUserId) {
  console.error("Set NOTCH_CLERK_USER_ID")
  process.exit(1)
}

console.log("Clerk user:", clerkUserId)
const dbId = await findPeopleDatabaseId()
console.log("Notion People database:", dbId)

const notionPeople = await loadNotionPeople(dbId)
console.log(`Notion pages: ${notionPeople.length}`)

const existingRes = await dest.query(
  `SELECT id, name, notion_page_id, image_url FROM notch_people WHERE clerk_user_id = $1`,
  [clerkUserId],
)
const byNotionId = new Map(
  existingRes.rows.filter((r) => r.notion_page_id).map((r) => [r.notion_page_id, r]),
)
const byName = new Map(existingRes.rows.map((r) => [r.name.trim().toLowerCase(), r]))

let inserted = 0
let updated = 0

for (const row of notionPeople) {
  const name = String(row.name || "").trim()
  if (!name || name === "Untitled") continue

  const lookupName = NAME_ALIASES.get(name.toLowerCase()) || name
  const match =
    byNotionId.get(row.notion_page_id) ||
    byName.get(name.toLowerCase()) ||
    byName.get(lookupName.toLowerCase()) ||
    null
  const imageUrl =
    match?.image_url?.trim() ? match.image_url : row.image_url

  if (match) {
    await dest.query(
      `UPDATE notch_people SET
         name = $2,
         nicknames = $3,
         email = COALESCE($4, email),
         image_url = COALESCE($5, image_url),
         role = COALESCE($6, role),
         notes = COALESCE($7, notes),
         birthday = COALESCE($8::date, birthday),
         notion_page_id = $1,
         updated_at = now()
       WHERE id = $9`,
      [
        row.notion_page_id,
        name,
        row.nicknames || [],
        row.email,
        imageUrl,
        row.role,
        row.notes,
        row.birthday,
        match.id,
      ],
    )
    byNotionId.set(row.notion_page_id, match)
    updated++
  } else {
    const ins = await dest.query(
      `INSERT INTO notch_people (
         clerk_user_id, name, nicknames, email, image_url, role, notes, birthday, notion_page_id
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::date,$9)
       RETURNING id`,
      [
        clerkUserId,
        name,
        row.nicknames || [],
        row.email,
        row.image_url,
        row.role,
        row.notes,
        row.birthday,
        row.notion_page_id,
      ],
    )
    const id = ins.rows[0].id
    byName.set(name.toLowerCase(), { id, name, notion_page_id: row.notion_page_id })
    inserted++
  }
}

const total = await dest.query(
  `SELECT COUNT(*)::int AS n FROM notch_people WHERE clerk_user_id = $1`,
  [clerkUserId],
)
console.log(`Done — inserted ${inserted}, updated ${updated}, total ${total.rows[0].n}`)
await dest.end()