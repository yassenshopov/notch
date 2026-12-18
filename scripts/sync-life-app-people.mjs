/**
 * Copy people (+ optional event_people links) from life-app Supabase → Notch notch_people.
 *
 * Reads life-app via REST (LIFE_SUPABASE_URL + LIFE_SUPABASE_SERVICE_ROLE_KEY from life-app .env).
 * Writes Notch via DATABASE_URL_UNPOOLED (postgres).
 *
 * Optional: NOTCH_CLERK_USER_ID=user_… (defaults to life-app people.user_id or app_kv_snapshots).
 */
import path from "path"
import { fileURLToPath } from "url"
import dotenv from "dotenv"
import pg from "pg"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const lifeRoot = path.resolve(root, "..", "life-app")

dotenv.config({ path: path.join(lifeRoot, ".env") })
const lifeUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
const lifeServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()

dotenv.config({ path: path.join(root, ".env"), override: true })
const destUrl =
  process.env.DATABASE_URL_UNPOOLED ||
  process.env.SUPABASE_DATABASE_URL_UNPOOLED ||
  process.env.DATABASE_URL ||
  ""

const clerkOverride = process.env.NOTCH_CLERK_USER_ID?.trim()
const migrateLinks = process.env.MIGRATE_EVENT_PEOPLE !== "0"

if (!lifeUrl || !lifeServiceKey) {
  console.error("Set life-app NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY")
  process.exit(1)
}
if (!destUrl) {
  console.error("Set Notch DATABASE_URL_UNPOOLED in .env")
  process.exit(1)
}

async function lifeFetch(table, query = "select=*") {
  const url = `${lifeUrl}/rest/v1/${table}?${query}`
  const rows = []
  let offset = 0
  const page = 500
  for (;;) {
    const res = await fetch(url, {
      headers: {
        apikey: lifeServiceKey,
        Authorization: `Bearer ${lifeServiceKey}`,
        Range: `${offset}-${offset + page - 1}`,
      },
    })
    if (!res.ok) {
      const body = await res.text()
      throw new Error(`${table} ${res.status}: ${body}`)
    }
    const batch = await res.json()
    if (!Array.isArray(batch) || batch.length === 0) break
    rows.push(...batch)
    if (batch.length < page) break
    offset += page
  }
  return rows
}

function pickEmail(row) {
  if (typeof row.email === "string" && row.email.trim()) return row.email.trim()
  return null
}

function pickBirthday(row) {
  if (row.birth_date) {
    const d = String(row.birth_date).slice(0, 10)
    return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null
  }
  if (row.birthday && typeof row.birthday === "object" && row.birthday.string) {
    const d = String(row.birthday.string).slice(0, 10)
    return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null
  }
  return null
}

function pickNotes(row) {
  const bits = []
  if (row.occupation) bits.push(`Occupation: ${row.occupation}`)
  if (row.from_location) bits.push(`From: ${row.from_location}`)
  if (row.currently_at) bits.push(`At: ${row.currently_at}`)
  if (row.contact_freq) bits.push(`Contact: ${row.contact_freq}`)
  if (row.tier) bits.push(`Tier: ${JSON.stringify(row.tier)}`)
  const text = bits.join("\n").trim()
  return text || null
}

function notchEventId(link) {
  const eventId = String(link.event_id ?? "").trim()
  const calId = link.calendar_id ? String(link.calendar_id).trim() : ""
  if (!eventId) return null
  if (eventId.includes(":")) return eventId
  if (calId) return `${calId}:${eventId}`
  return eventId
}

{
  const bootstrap = new pg.Client({
    connectionString: destUrl,
    ssl: { rejectUnauthorized: false },
  })
  await bootstrap.connect()
  await bootstrap.query(`
    ALTER TABLE public.notch_people ADD COLUMN IF NOT EXISTS life_app_person_id uuid;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_notch_people_life_app
      ON public.notch_people (clerk_user_id, life_app_person_id)
      WHERE life_app_person_id IS NOT NULL;
  `)
  await bootstrap.end()
}

let lifePeople = []
try {
  console.log("Fetching life-app people from Supabase REST…")
  lifePeople = await lifeFetch("people")
  console.log(`life-app people: ${lifePeople.length}`)
} catch (err) {
  console.warn("life-app Supabase unreachable:", err.message)
  console.warn("Run: node scripts/sync-notion-people.mjs")
  process.exit(0)
}
if (lifePeople.length === 0) {
  console.log("No rows in life-app people table.")
  process.exit(0)
}

const dest = new pg.Client({
  connectionString: destUrl,
  ssl: { rejectUnauthorized: false },
})
await dest.connect()

let clerkUserId = clerkOverride
if (!clerkUserId && lifePeople[0]?.user_id) {
  clerkUserId = String(lifePeople[0].user_id)
}
if (!clerkUserId) {
  const kv = await dest.query(
    `SELECT clerk_user_id FROM app_kv_snapshots
     WHERE clerk_user_id IS NOT NULL AND clerk_user_id <> ''
     ORDER BY updated_at DESC NULLS LAST LIMIT 1`,
  )
  clerkUserId = kv.rows[0]?.clerk_user_id
}
if (!clerkUserId) {
  console.error("Set NOTCH_CLERK_USER_ID or ensure app_kv_snapshots has your Clerk id")
  process.exit(1)
}
console.log("Notch clerk_user_id:", clerkUserId)

let inserted = 0
let updated = 0
let skipped = 0

for (const row of lifePeople) {
  const lifeId = row.id
  const name = String(row.name ?? "").trim()
  if (!name) {
    skipped++
    continue
  }

  const payload = {
    clerk_user_id: clerkUserId,
    name,
    nicknames: Array.isArray(row.nicknames) ? row.nicknames : [],
    email: pickEmail(row),
    image_url: row.image_url || null,
    company: row.company?.trim?.() || null,
    role: row.occupation?.trim?.() || row.role?.trim?.() || null,
    relationship: row.relationship?.trim?.() || null,
    notes: pickNotes(row),
    birthday: pickBirthday(row),
    life_app_person_id: lifeId,
    created_at: row.created_at || new Date().toISOString(),
    updated_at: row.updated_at || new Date().toISOString(),
  }

  const existing = await dest.query(
    `SELECT id FROM notch_people
     WHERE clerk_user_id = $1 AND (life_app_person_id = $2 OR id = $2)
     LIMIT 1`,
    [clerkUserId, lifeId],
  )

  if (existing.rows[0]?.id) {
    await dest.query(
      `UPDATE notch_people SET
         name = $3, nicknames = $4, email = $5, image_url = $6,
         company = $7, role = $8, relationship = $9, notes = $10, birthday = $11,
         life_app_person_id = $2, updated_at = $12
       WHERE id = $13`,
      [
        clerkUserId,
        lifeId,
        payload.name,
        payload.nicknames,
        payload.email,
        payload.image_url,
        payload.company,
        payload.role,
        payload.relationship,
        payload.notes,
        payload.birthday,
        payload.updated_at,
        existing.rows[0].id,
      ],
    )
    updated++
  } else {
    await dest.query(
      `INSERT INTO notch_people (
         id, clerk_user_id, name, nicknames, email, image_url,
         company, role, relationship, notes, birthday, life_app_person_id,
         created_at, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$1,$12,$13)`,
      [
        lifeId,
        clerkUserId,
        payload.name,
        payload.nicknames,
        payload.email,
        payload.image_url,
        payload.company,
        payload.role,
        payload.relationship,
        payload.notes,
        payload.birthday,
        payload.created_at,
        payload.updated_at,
      ],
    )
    inserted++
  }
}

console.log(`People: inserted ${inserted}, updated ${updated}, skipped ${skipped}`)

if (migrateLinks) {
  let links
  try {
    links = await lifeFetch("event_people", "select=event_id,calendar_id,person_id,user_id")
  } catch (e) {
    console.warn("event_people fetch skipped:", e.message)
    links = []
  }

  const idMapRes = await dest.query(
    `SELECT id, life_app_person_id FROM notch_people WHERE clerk_user_id = $1 AND life_app_person_id IS NOT NULL`,
    [clerkUserId],
  )
  const personIdByLife = new Map(
    idMapRes.rows.map((r) => [r.life_app_person_id, r.id]),
  )

  let linkInserted = 0
  let linkSkipped = 0
  for (const link of links) {
    if (link.user_id && String(link.user_id) !== clerkUserId) continue
    const personId = personIdByLife.get(link.person_id) || link.person_id
    const eventId = notchEventId(link)
    if (!personId || !eventId) {
      linkSkipped++
      continue
    }
    const res = await dest.query(
      `INSERT INTO notch_event_people (clerk_user_id, event_id, calendar_id, person_id)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (clerk_user_id, event_id, person_id) DO NOTHING`,
      [clerkUserId, eventId, link.calendar_id || null, personId],
    )
    if (res.rowCount) linkInserted++
    else linkSkipped++
  }
  console.log(`Event links: inserted ${linkInserted}, skipped ${linkSkipped}`)
}

const total = await dest.query(
  `SELECT COUNT(*)::int AS n FROM notch_people WHERE clerk_user_id = $1`,
  [clerkUserId],
)
console.log("Notch people total for user:", total.rows[0].n)
await dest.end()
console.log("Done.")