import type { SupabaseClient } from "@supabase/supabase-js"
import { formatSupabaseClerkError } from "./clerk-supabase"

export const PEOPLE_IMAGES_BUCKET = "people-images"

export type NotchPerson = {
  id: string
  name: string
  nicknames: string[]
  email: string | null
  imageUrl: string | null
  company: string | null
  role: string | null
  relationship: string | null
  notes: string | null
  /** ISO date YYYY-MM-DD */
  birthday: string | null
  createdAt: string
  updatedAt: string
}

export type NotchEventPersonLink = {
  id: string
  eventId: string
  calendarId: string | null
  personId: string
}

type PeopleRow = {
  id: string
  name: string
  nicknames: string[] | null
  email: string | null
  image_url: string | null
  company: string | null
  role: string | null
  relationship: string | null
  notes: string | null
  birthday: string | null
  created_at: string
  updated_at: string
}

type PeopleRowLegacy = Pick<
  PeopleRow,
  "id" | "name" | "nicknames" | "email" | "image_url" | "created_at" | "updated_at"
>

type LinkRow = {
  id: string
  event_id: string
  calendar_id: string | null
  person_id: string
}

function mapLegacyPerson(row: PeopleRowLegacy): NotchPerson {
  return mapPerson({
    ...row,
    company: null,
    role: null,
    relationship: null,
    notes: null,
    birthday: null,
  })
}

function mapPerson(row: PeopleRow): NotchPerson {
  return {
    id: row.id,
    name: row.name,
    nicknames: row.nicknames ?? [],
    email: row.email,
    imageUrl: row.image_url,
    company: row.company,
    role: row.role,
    relationship: row.relationship,
    notes: row.notes,
    birthday: row.birthday,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

const PERSON_SELECT =
  "id, name, nicknames, email, image_url, company, role, relationship, notes, birthday, created_at, updated_at"

const PERSON_SELECT_LEGACY =
  "id, name, nicknames, email, image_url, created_at, updated_at"

function missingPeopleColumnError(message: string) {
  return /column notch_people\.\w+ does not exist/i.test(message)
}

export async function listNotchPeople(
  client: SupabaseClient,
  clerkUserId: string,
): Promise<{ people: NotchPerson[]; error?: string }> {
  let { data, error } = await client
    .from("notch_people")
    .select(PERSON_SELECT)
    .eq("clerk_user_id", clerkUserId)
    .order("name", { ascending: true })

  if (error && missingPeopleColumnError(error.message)) {
    const legacy = await client
      .from("notch_people")
      .select(PERSON_SELECT_LEGACY)
      .eq("clerk_user_id", clerkUserId)
      .order("name", { ascending: true })
    if (legacy.error) {
      return { people: [], error: formatSupabaseClerkError(legacy.error.message) }
    }
    return {
      people: ((legacy.data ?? []) as PeopleRowLegacy[]).map(mapLegacyPerson),
    }
  }

  if (error) {
    return { people: [], error: formatSupabaseClerkError(error.message) }
  }
  return { people: (data as PeopleRow[]).map(mapPerson) }
}

export async function listNotchEventPeopleLinks(
  client: SupabaseClient,
  clerkUserId: string,
): Promise<{ links: NotchEventPersonLink[]; error?: string }> {
  const { data, error } = await client
    .from("notch_event_people")
    .select("id, event_id, calendar_id, person_id")
    .eq("clerk_user_id", clerkUserId)

  if (error) {
    return { links: [], error: formatSupabaseClerkError(error.message) }
  }
  return {
    links: (data as LinkRow[]).map((row) => ({
      id: row.id,
      eventId: row.event_id,
      calendarId: row.calendar_id,
      personId: row.person_id,
    })),
  }
}

export type UpsertNotchPersonInput = {
  name: string
  nicknames?: string[]
  email?: string | null
  company?: string | null
  role?: string | null
  relationship?: string | null
  notes?: string | null
  birthday?: string | null
}

function personPayloadLegacy(input: UpsertNotchPersonInput) {
  return {
    name: input.name.trim(),
    nicknames: input.nicknames ?? [],
    email: input.email?.trim() || null,
  }
}

function personPayload(input: UpsertNotchPersonInput) {
  return {
    ...personPayloadLegacy(input),
    company: input.company?.trim() || null,
    role: input.role?.trim() || null,
    relationship: input.relationship?.trim() || null,
    notes: input.notes?.trim() || null,
    birthday: input.birthday?.trim().slice(0, 10) || null,
  }
}

export async function createNotchPerson(
  client: SupabaseClient,
  clerkUserId: string,
  input: UpsertNotchPersonInput,
): Promise<{ person: NotchPerson | null; error?: string }> {
  const name = input.name.trim()
  if (!name) return { person: null, error: "Name is required" }

  const rowInput = { ...input, name }
  let { data, error } = await client
    .from("notch_people")
    .insert({
      clerk_user_id: clerkUserId,
      ...personPayload(rowInput),
    })
    .select(PERSON_SELECT)
    .single()

  if (error && missingPeopleColumnError(error.message)) {
    ;({ data, error } = await client
      .from("notch_people")
      .insert({
        clerk_user_id: clerkUserId,
        ...personPayloadLegacy(rowInput),
      })
      .select(PERSON_SELECT_LEGACY)
      .single())
  }

  if (error) {
    return { person: null, error: formatSupabaseClerkError(error.message) }
  }
  return { person: mapPerson(data as PeopleRow) }
}

export async function updateNotchPerson(
  client: SupabaseClient,
  clerkUserId: string,
  personId: string,
  input: UpsertNotchPersonInput,
): Promise<{ person: NotchPerson | null; error?: string }> {
  const name = input.name.trim()
  if (!name) return { person: null, error: "Name is required" }

  const rowInput = { ...input, name }
  let { data, error } = await client
    .from("notch_people")
    .update({
      ...personPayload(rowInput),
      updated_at: new Date().toISOString(),
    })
    .eq("clerk_user_id", clerkUserId)
    .eq("id", personId)
    .select(PERSON_SELECT)
    .single()

  if (error && missingPeopleColumnError(error.message)) {
    ;({ data, error } = await client
      .from("notch_people")
      .update({
        ...personPayloadLegacy(rowInput),
        updated_at: new Date().toISOString(),
      })
      .eq("clerk_user_id", clerkUserId)
      .eq("id", personId)
      .select(PERSON_SELECT_LEGACY)
      .single())
  }

  if (error) {
    return { person: null, error: formatSupabaseClerkError(error.message) }
  }
  return { person: mapPerson(data as PeopleRow) }
}

export async function deleteNotchPerson(
  client: SupabaseClient,
  clerkUserId: string,
  personId: string,
): Promise<{ error?: string }> {
  const { error } = await client
    .from("notch_people")
    .delete()
    .eq("clerk_user_id", clerkUserId)
    .eq("id", personId)

  if (error) return { error: formatSupabaseClerkError(error.message) }
  return {}
}

export async function linkPersonToCalendarEvent(
  client: SupabaseClient,
  clerkUserId: string,
  args: { eventId: string; calendarId?: string | null; personId: string },
): Promise<{ link: NotchEventPersonLink | null; error?: string }> {
  const { data, error } = await client
    .from("notch_event_people")
    .insert({
      clerk_user_id: clerkUserId,
      event_id: args.eventId,
      calendar_id: args.calendarId ?? null,
      person_id: args.personId,
    })
    .select("id, event_id, calendar_id, person_id")
    .single()

  if (error) {
    if (error.code === "23505") {
      return {
        link: null,
        error: "This person is already linked to the event",
      }
    }
    return { link: null, error: formatSupabaseClerkError(error.message) }
  }
  const row = data as LinkRow
  return {
    link: {
      id: row.id,
      eventId: row.event_id,
      calendarId: row.calendar_id,
      personId: row.person_id,
    },
  }
}

export async function unlinkPersonFromCalendarEvent(
  client: SupabaseClient,
  clerkUserId: string,
  args: { eventId: string; personId: string },
): Promise<{ error?: string }> {
  const { error } = await client
    .from("notch_event_people")
    .delete()
    .eq("clerk_user_id", clerkUserId)
    .eq("event_id", args.eventId)
    .eq("person_id", args.personId)

  if (error) return { error: formatSupabaseClerkError(error.message) }
  return {}
}

function storagePath(clerkUserId: string, personId: string, ext: string) {
  return `${clerkUserId}/${personId}.${ext}`
}

export async function uploadNotchPersonImage(
  client: SupabaseClient,
  clerkUserId: string,
  personId: string,
  file: File,
): Promise<{ imageUrl: string | null; error?: string }> {
  const mime = file.type || "image/jpeg"
  const ext =
    mime === "image/png"
      ? "png"
      : mime === "image/webp"
        ? "webp"
        : mime === "image/gif"
          ? "gif"
          : "jpg"

  const path = storagePath(clerkUserId, personId, ext)
  const bytes = new Uint8Array(await file.arrayBuffer())

  const { error: uploadError } = await client.storage.from(PEOPLE_IMAGES_BUCKET).upload(path, bytes, {
    contentType: mime,
    upsert: true,
  })

  if (uploadError) {
    return { imageUrl: null, error: uploadError.message }
  }

  const { data: urlData } = client.storage.from(PEOPLE_IMAGES_BUCKET).getPublicUrl(path)
  const imageUrl = urlData.publicUrl

  const { error: updateError } = await client
    .from("notch_people")
    .update({ image_url: imageUrl, updated_at: new Date().toISOString() })
    .eq("clerk_user_id", clerkUserId)
    .eq("id", personId)

  if (updateError) {
    return { imageUrl: null, error: formatSupabaseClerkError(updateError.message) }
  }

  return { imageUrl }
}

export function personEmailKey(person: NotchPerson): string {
  const email = person.email?.trim().toLowerCase()
  if (email) return email
  return `notch-person:${person.id}`
}

export function parseNotchPersonIdFromEmail(email: string): string | null {
  const trimmed = email.trim()
  if (!trimmed.startsWith("notch-person:")) return null
  const id = trimmed.slice("notch-person:".length).trim()
  return id || null
}