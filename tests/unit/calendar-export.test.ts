import { describe, expect, it } from "vitest"
import {
  buildCalendarEventsExport,
  eventOverlapsDateRange,
  type CalendarEvent,
} from "../../src/lib/calendar"

const timed = (start: string, end: string): CalendarEvent => ({
  id: `c:${start}`,
  summary: "Meet",
  start,
  end,
  allDay: false,
  location: null,
  joinUrl: null,
})

describe("calendar export range", () => {
  it("includes timed events that overlap the range", () => {
    const e = timed("2026-12-18T15:00:00", "2026-12-18T16:00:00")
    expect(eventOverlapsDateRange(e, "2026-12-18", "2026-12-18")).toBe(true)
    expect(eventOverlapsDateRange(e, "2026-12-19", "2026-12-20")).toBe(false)
  })

  it("treats multi-day timed events as overlapping each local day in between", () => {
    const sleep = timed("2026-12-19T23:00:00", "2026-12-21T08:00:00")
    expect(eventOverlapsDateRange(sleep, "2026-12-19", "2026-12-19")).toBe(true)
    expect(eventOverlapsDateRange(sleep, "2026-12-20", "2026-12-20")).toBe(true)
    expect(eventOverlapsDateRange(sleep, "2026-12-21", "2026-12-21")).toBe(true)
    expect(eventOverlapsDateRange(sleep, "2026-12-18", "2026-12-18")).toBe(false)
  })

  it("builds export document with full event payloads", () => {
    const events = [timed("2026-12-10T10:00:00", "2026-12-10T11:00:00")]
    const doc = buildCalendarEventsExport(events, "2026-12-01", "2026-12-31")
    expect(doc.eventCount).toBe(1)
    expect(doc.events[0].summary).toBe("Meet")
    expect(doc.range.start).toBe("2026-12-01")
  })
})