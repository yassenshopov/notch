import type { CalendarEvent, CalendarSource } from "./calendar"
import { eventCalendarId } from "./calendar"
import { DEFAULT_CALENDAR_COLOR } from "./google-calendar-colors"

/** Suggested swatches when picking a calendar color in settings. */
export const NOTCH_CALENDAR_SWATCHES = [
  "#4285f4",
  "#33b679",
  "#8e24aa",
  "#e67c73",
  "#f6bf26",
  "#f4511e",
  "#039be5",
  "#7986cb",
  "#0b8043",
  "#d50000",
] as const

const HEX = /^#[0-9a-fA-F]{6}$/

export function isValidCalendarColor(value: string) {
  return HEX.test(value.trim())
}

export function resolveCalendarColor(
  calendarId: string,
  googleHex: string | null | undefined,
  overrides: Record<string, string> | undefined,
  fallbackIndex = 0,
): string {
  const custom = overrides?.[calendarId]?.trim()
  if (custom && isValidCalendarColor(custom)) return custom
  const fromGoogle = googleHex?.trim()
  if (fromGoogle && isValidCalendarColor(fromGoogle)) return fromGoogle
  return NOTCH_CALENDAR_SWATCHES[fallbackIndex % NOTCH_CALENDAR_SWATCHES.length]!
}

/** Candidate calendar ids for settings / snapshot color maps (handles id prefix vs calendarId). */
export function calendarColorLookupKeys(
  event: Pick<CalendarEvent, "id" | "calendarId">,
): string[] {
  const keys: string[] = []
  const push = (raw: string | null | undefined) => {
    const id = raw?.trim()
    if (!id || keys.includes(id)) return
    keys.push(id)
  }
  push(event.calendarId)
  const colon = event.id.indexOf(":")
  if (colon >= 0) push(event.id.slice(0, colon))
  push(eventCalendarId(event))
  return keys
}

function pickColorFromMap(
  map: Record<string, string> | undefined,
  keys: readonly string[],
): string | null {
  if (!map) return null
  for (const key of keys) {
    const color = map[key]?.trim()
    if (color && isValidCalendarColor(color)) return color
  }
  return null
}

export function eventDisplayColor(
  event: Pick<CalendarEvent, "color" | "calendarId" | "id">,
  calendarColorOverrides?: Record<string, string>,
  /** Google-synced calendar color per calendar id (before Notch overrides). */
  calendarColorsById?: Record<string, string>,
  /** When set, used for calendar-level fallback after per-event colors. */
  resolvedCalendarColorsById?: Record<string, string>,
): string {
  const keys = calendarColorLookupKeys(event)

  const notch = pickColorFromMap(calendarColorOverrides, keys)
  if (notch) return notch

  const eventHex = event.color?.trim()
  if (eventHex && isValidCalendarColor(eventHex)) return eventHex

  const fromCalendar = pickColorFromMap(
    resolvedCalendarColorsById ?? calendarColorsById,
    keys,
  )
  if (fromCalendar) return fromCalendar

  return DEFAULT_CALENDAR_COLOR
}

export function withCalendarColorOverrides(
  calendars: CalendarSource[],
  overrides: Record<string, string> | undefined,
): CalendarSource[] {
  if (!overrides || Object.keys(overrides).length === 0) return calendars
  return calendars.map((cal, index) => ({
    ...cal,
    color: resolveCalendarColor(cal.id, cal.color, overrides, index),
  }))
}