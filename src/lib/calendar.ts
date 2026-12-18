import type { ClockFormat } from "../config/settings"
import { formatClock } from "./utils"

export type CalendarSource = {
  id: string
  summary: string
  color: string
  writable?: boolean
}

export type CalendarEventAttendee = {
  email: string
  name: string | null
  optional: boolean
  responseStatus: string | null
}

export type CalendarEvent = {
  id: string
  summary: string
  start: string
  end: string
  allDay: boolean
  location: string | null
  joinUrl: string | null
  /** Google Calendar / event color (hex) */
  color?: string | null
  calendarId?: string | null
  calendarName?: string | null
  description?: string | null
  htmlLink?: string | null
  organizerName?: string | null
  organizerEmail?: string | null
  attendees?: CalendarEventAttendee[]
  status?: string | null
  visibility?: string | null
}

export type CalendarSnapshot = {
  configured: boolean
  connected: boolean
  calendars?: CalendarSource[]
  events: CalendarEvent[]
  error?: string | null
}

const emptySnapshot: CalendarSnapshot = {
  configured: false,
  connected: false,
  calendars: [],
  events: [],
}

const DEFAULT_CALENDAR_COLOR = "#039be5"

export function eventCalendarId(event: Pick<CalendarEvent, "id" | "calendarId">): string {
  if (event.calendarId) return event.calendarId
  const i = event.id.indexOf(":")
  return i >= 0 ? event.id.slice(0, i) : event.id
}

export function googleCalendarEventRef(
  event: CalendarEvent,
): { calendarId: string; eventId: string } | null {
  if (isOptimisticCalendarEventId(event.id)) return null
  const calendarId = eventCalendarId(event)
  const i = event.id.indexOf(":")
  const eventId = i >= 0 ? event.id.slice(i + 1) : event.id
  if (!calendarId || !eventId) return null
  return { calendarId, eventId }
}

export function canDeleteCalendarEvent(
  event: CalendarEvent,
  calendars: readonly CalendarSource[],
): boolean {
  if (isOptimisticCalendarEventId(event.id)) return true
  const calId = eventCalendarId(event)
  const cal = calendars.find((c) => c.id === calId)
  return cal?.writable === true
}

export function mergeCalendarSources(snapshot: CalendarSnapshot): CalendarSource[] {
  const byId = new Map<string, CalendarSource>()
  for (const cal of snapshot.calendars ?? []) {
    byId.set(cal.id, cal)
  }
  for (const event of snapshot.events) {
    const id = eventCalendarId(event)
    if (byId.has(id)) continue
    byId.set(id, {
      id,
      summary: event.calendarName?.trim() || id,
      color: event.color?.trim() || DEFAULT_CALENDAR_COLOR,
    })
  }
  return [...byId.values()].sort((a, b) =>
    a.summary.localeCompare(b.summary, undefined, { sensitivity: "base" }),
  )
}

export function filterEventsByHiddenCalendars(
  events: CalendarEvent[],
  hiddenCalendarIds: readonly string[],
): CalendarEvent[] {
  if (hiddenCalendarIds.length === 0) return events
  const hidden = new Set(hiddenCalendarIds)
  return events.filter((event) => !hidden.has(eventCalendarId(event)))
}

export async function fetchCalendarSnapshot(options?: {
  force?: boolean
}): Promise<CalendarSnapshot> {
  void options
  try {
    if (window.notch?.calendar?.snapshot) {
      const snap = await window.notch.calendar.snapshot(options)
      return snap ?? emptySnapshot
    }
    const { canReadIntegrationsFromSupabase, readCalendarFromSupabase } = await import(
      "./mobile-supabase-read"
    )
    if (canReadIntegrationsFromSupabase()) {
      const remote = await readCalendarFromSupabase()
      if (remote) return remote
      const { isClerkSupabaseConfigured } = await import("./clerk-supabase")
      return {
        ...emptySnapshot,
        configured: isClerkSupabaseConfigured(),
        error: "sync_pending",
      }
    }
    return emptySnapshot
  } catch {
    return { ...emptySnapshot, error: "calendar_error" }
  }
}

export async function connectGoogleCalendar(): Promise<CalendarSnapshot> {
  try {
    const snap = await window.notch?.calendar?.connect()
    return snap ?? emptySnapshot
  } catch {
    return { configured: true, connected: false, events: [], error: "calendar_connect_failed" }
  }
}

export async function disconnectGoogleCalendar(): Promise<CalendarSnapshot> {
  try {
    const snap = await window.notch?.calendar?.disconnect()
    return snap ?? emptySnapshot
  } catch {
    return { ...emptySnapshot, error: "calendar_error" }
  }
}

export function upcomingEvents(events: CalendarEvent[], limit = 3, now = Date.now()) {
  return events
    .filter((e) => new Date(e.end).getTime() >= now - 5 * 60 * 1000)
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())
    .slice(0, limit)
}

export function nextEvent(events: CalendarEvent[], now = Date.now()) {
  return upcomingEvents(events, 1, now)[0] ?? null
}

export function eventsOnDay(events: CalendarEvent[], dayKey: string) {
  return events.filter((e) => e.start.slice(0, 10) === dayKey)
}

function dayStartMs(dayKey: string) {
  return new Date(`${dayKey}T00:00:00`).getTime()
}

function dayEndMs(dayKey: string) {
  return new Date(`${dayKey}T23:59:59.999`).getTime()
}

/** Whether an event overlaps an inclusive calendar-date range (local). */
export function eventOverlapsDateRange(
  event: CalendarEvent,
  startKey: string,
  endKey: string,
) {
  const rangeStart = dayStartMs(startKey)
  const rangeEnd = dayEndMs(endKey)
  if (Number.isNaN(rangeStart) || Number.isNaN(rangeEnd) || rangeStart > rangeEnd) {
    return false
  }

  let eventStart = new Date(event.start).getTime()
  let eventEnd = new Date(event.end).getTime()
  if (event.allDay) {
    const startDay = event.start.slice(0, 10)
    const endExclusive = event.end.slice(0, 10)
    eventStart = dayStartMs(startDay)
    const inclusiveEnd = new Date(`${endExclusive}T12:00:00`)
    inclusiveEnd.setDate(inclusiveEnd.getDate() - 1)
    const y = inclusiveEnd.getFullYear()
    const m = String(inclusiveEnd.getMonth() + 1).padStart(2, "0")
    const d = String(inclusiveEnd.getDate()).padStart(2, "0")
    eventEnd = dayEndMs(`${y}-${m}-${d}`)
  }

  if (Number.isNaN(eventStart) || Number.isNaN(eventEnd)) return false
  return eventStart <= rangeEnd && eventEnd >= rangeStart
}

export function filterEventsInDateRange(
  events: readonly CalendarEvent[],
  startKey: string,
  endKey: string,
) {
  return events
    .filter((event) => eventOverlapsDateRange(event, startKey, endKey))
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())
}

export type CalendarEventsExport = {
  exportedAt: string
  range: { start: string; end: string }
  eventCount: number
  events: CalendarEvent[]
}

export function buildCalendarEventsExport(
  events: readonly CalendarEvent[],
  startKey: string,
  endKey: string,
): CalendarEventsExport {
  const inRange = filterEventsInDateRange(events, startKey, endKey)
  return {
    exportedAt: new Date().toISOString(),
    range: { start: startKey, end: endKey },
    eventCount: inRange.length,
    events: inRange,
  }
}

export function isOptimisticCalendarEventId(id: string) {
  return id.startsWith("optimistic:")
}

export function calendarEventsEquivalent(a: CalendarEvent, b: CalendarEvent) {
  if (a.id === b.id) return true
  return (
    eventCalendarId(a) === eventCalendarId(b) &&
    a.start === b.start &&
    a.end === b.end &&
    a.summary === b.summary
  )
}

export function mergeOptimisticCalendarEvents(
  events: readonly CalendarEvent[],
  optimistic: readonly CalendarEvent[],
): CalendarEvent[] {
  if (optimistic.length === 0) return [...events]
  const ids = new Set(events.map((e) => e.id))
  const extra = optimistic.filter((e) => !ids.has(e.id))
  if (extra.length === 0) return [...events]
  return [...events, ...extra].sort(
    (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime(),
  )
}

export function pruneReconciledOptimisticEvents(
  snapshotEvents: readonly CalendarEvent[],
  optimistic: readonly CalendarEvent[],
): CalendarEvent[] {
  if (optimistic.length === 0) return [...optimistic]
  return optimistic.filter(
    (opt) => !snapshotEvents.some((s) => calendarEventsEquivalent(opt, s)),
  )
}

export async function openCalendarUrl(url: string) {
  if (!/^https?:\/\//i.test(url)) return
  await window.notch?.calendar?.openUrl(url)
}

export type CreateCalendarEventInput = {
  calendarId: string
  summary: string
  start: string
  end: string
  timeZone?: string
  location?: string | null
}

export type CreateCalendarEventResult =
  | { ok: true; event: CalendarEvent }
  | { ok: false; error: string }

export async function createGoogleCalendarEvent(
  input: CreateCalendarEventInput,
): Promise<CreateCalendarEventResult> {
  try {
    if (!window.notch?.calendar?.createEvent) {
      return { ok: false, error: "unavailable" }
    }
    const result = await window.notch.calendar.createEvent(input)
    if (result?.ok) return result
    return { ok: false, error: result?.error ?? "create_failed" }
  } catch {
    return { ok: false, error: "create_failed" }
  }
}

export type DeleteCalendarEventInput = {
  calendarId: string
  eventId: string
}

export type DeleteCalendarEventResult = { ok: true } | { ok: false; error: string }

export async function deleteGoogleCalendarEvent(
  input: DeleteCalendarEventInput,
): Promise<DeleteCalendarEventResult> {
  try {
    if (!window.notch?.calendar?.deleteEvent) {
      return { ok: false, error: "unavailable" }
    }
    const result = await window.notch.calendar.deleteEvent(input)
    if (result?.ok) return result
    return { ok: false, error: result?.error ?? "delete_failed" }
  } catch {
    return { ok: false, error: "delete_failed" }
  }
}

export type MoveCalendarEventInput = {
  calendarId: string
  eventId: string
  destinationCalendarId: string
}

export type MoveCalendarEventResult =
  | { ok: true; event: CalendarEvent }
  | { ok: false; error: string }

export async function moveGoogleCalendarEvent(
  input: MoveCalendarEventInput,
): Promise<MoveCalendarEventResult> {
  try {
    if (!window.notch?.calendar?.moveEvent) {
      return { ok: false, error: "unavailable" }
    }
    const result = await window.notch.calendar.moveEvent(input)
    if (result?.ok) return result
    return { ok: false, error: result?.error ?? "move_failed" }
  } catch {
    return { ok: false, error: "move_failed" }
  }
}

const ATTENDEE_STATUS_LABEL: Record<string, string> = {
  accepted: "Yes",
  declined: "No",
  tentative: "Maybe",
  needsAction: "Awaiting",
}

export function attendeeStatusLabel(status: string | null | undefined) {
  if (!status) return "Invited"
  return ATTENDEE_STATUS_LABEL[status] ?? status
}

export function formatEventSchedule(event: CalendarEvent, clockFormat: ClockFormat): string {
  if (event.allDay) {
    const startKey = event.start.slice(0, 10)
    const endKey = event.end.slice(0, 10)
    const start = new Date(`${startKey}T12:00:00`)
    const endExclusive = new Date(`${endKey}T12:00:00`)
    const endInclusive = new Date(endExclusive)
    endInclusive.setDate(endInclusive.getDate() - 1)
    const fmt: Intl.DateTimeFormatOptions = {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    }
    if (endExclusive.getTime() <= start.getTime() + 86400000) {
      return start.toLocaleDateString(undefined, fmt)
    }
    const left = start.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
    })
    const right = endInclusive.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    })
    return `${left} – ${right}`
  }

  const start = new Date(event.start)
  const end = new Date(event.end)
  const sameDay = event.start.slice(0, 10) === event.end.slice(0, 10)
  const dateFmt: Intl.DateTimeFormatOptions = {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }
  const timeRange = `${formatClock(event.start, clockFormat)} – ${formatClock(event.end, clockFormat)}`
  if (sameDay) {
    return `${start.toLocaleDateString(undefined, dateFmt)} · ${timeRange}`
  }
  const left = `${start.toLocaleDateString(undefined, dateFmt)} · ${formatClock(event.start, clockFormat)}`
  const right = `${end.toLocaleDateString(undefined, dateFmt)} · ${formatClock(event.end, clockFormat)}`
  return `${left} – ${right}`
}

export function mapsUrlForLocation(location: string) {
  const q = location.trim()
  if (!q) return null
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`
}
