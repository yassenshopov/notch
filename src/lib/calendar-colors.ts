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

export function eventDisplayColor(
  event: Pick<CalendarEvent, "color" | "calendarId" | "id">,
  calendarColorOverrides?: Record<string, string>,
  /** When set, used instead of per-event Google colors if no custom override. */
  calendarColorsById?: Record<string, string>,
): string {
  const calId = eventCalendarId(event)
  const custom = calendarColorOverrides?.[calId]?.trim()
  if (custom && isValidCalendarColor(custom)) return custom
  const fromCalendar = calendarColorsById?.[calId]?.trim()
  if (fromCalendar && isValidCalendarColor(fromCalendar)) return fromCalendar
  return event.color?.trim() || DEFAULT_CALENDAR_COLOR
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