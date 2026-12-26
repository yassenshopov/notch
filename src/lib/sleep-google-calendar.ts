import type { CalendarSource } from "./calendar"
import type { UpsertSleepSessionInput } from "./notch-sleep"
import { isElectronNotch } from "./platform/runtime"

export const SLEEP_GCAL_TARGET_CALENDAR = "Fitness & Health (new)"
export const SLEEP_GCAL_EVENT_TITLE = "Sleep"

export function normalizeSleepCalendarSummary(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/&amp;/g, "&")
}

export function sleepCalendarSummaryMatches(a: string, b: string): boolean {
  return normalizeSleepCalendarSummary(a) === normalizeSleepCalendarSummary(b)
}

export function calendarRowMatchesSleepTarget(
  cal: Pick<CalendarSource, "summary" | "writable"> & {
    summaryOverride?: string
    canonicalSummary?: string
    summaryRaw?: string
  },
): boolean {
  const canonical = cal.canonicalSummary ?? cal.summaryRaw ?? cal.summary
  return sleepCalendarSummaryMatches(canonical, SLEEP_GCAL_TARGET_CALENDAR)
}

/** Same list the Calendar settings UI uses — exact name match only (never “Health” / “Fitness”). */
export function findSleepTargetCalendarId(
  calendars: CalendarSource[] | undefined,
): string | null {
  if (!calendars?.length) return null
  const target = SLEEP_GCAL_TARGET_CALENDAR
  const writable = calendars.filter(
    (c) => c.writable !== false && calendarRowMatchesSleepTarget(c),
  )
  if (writable.length === 0) return null
  const exact = writable.find((c) => sleepCalendarSummaryMatches(c.summary, target))
  return (exact ?? writable[0])?.id ?? null
}

export type CreateSleepGoogleCalendarResult =
  | { ok: true }
  | { ok: false; error: string }

const ERROR_MESSAGES: Record<string, string> = {
  unavailable: "Google Calendar is only available in desktop Notch.",
  not_connected: "Connect Google Calendar in Settings first.",
  calendar_create_denied:
    `Could not create the ${SLEEP_GCAL_TARGET_CALENDAR} calendar. Reconnect Google Calendar in Settings (disconnect, then connect) to allow new calendars, or turn off the calendar switch.`,
  calendar_target_missing: `Could not resolve the writable “${SLEEP_GCAL_TARGET_CALENDAR}” calendar. Open Calendar settings, ensure it is enabled, refresh the calendar list, then try again—or turn off sleep sync.`,
  calendar_write_denied:
    `Google Calendar rejected writing to “${SLEEP_GCAL_TARGET_CALENDAR}”. Reconnect Google Calendar in Settings and ensure you have write access to that calendar.`,
  calendar_create_failed: `Could not create the ${SLEEP_GCAL_TARGET_CALENDAR} calendar.`,
  create_failed: "Could not create the Sleep event.",
  invalid_payload: "Invalid sleep times for the calendar event.",
  timeout: "Google Calendar took too long to respond. Try again.",
}

export function sleepGoogleCalendarErrorMessage(code: string): string {
  return ERROR_MESSAGES[code] ?? "Google Calendar sync failed."
}

export async function createSleepGoogleCalendarEvent(
  input: Pick<UpsertSleepSessionInput, "sleepStart" | "sleepEnd">,
): Promise<CreateSleepGoogleCalendarResult> {
  if (!isElectronNotch()) {
    return { ok: false, error: "unavailable" }
  }
  if (!window.notch?.calendar?.createSleepEvent) {
    return { ok: false, error: "unavailable" }
  }
  const IPC_TIMEOUT_MS = 20_000
  try {
    const result = await Promise.race([
      window.notch.calendar.createSleepEvent({
        sleepStart: input.sleepStart,
        sleepEnd: input.sleepEnd,
        calendarName: SLEEP_GCAL_TARGET_CALENDAR,
      }),
      new Promise<null>((resolve) => {
        setTimeout(() => resolve(null), IPC_TIMEOUT_MS)
      }),
    ])
    if (result === null) return { ok: false, error: "timeout" }
    if (result?.ok) return { ok: true }
    return { ok: false, error: result?.error ?? "create_failed" }
  } catch {
    return { ok: false, error: "create_failed" }
  }
}