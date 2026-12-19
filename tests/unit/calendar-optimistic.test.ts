import { describe, expect, it } from "vitest"
import {
  calendarEventsEquivalent,
  mergeOptimisticCalendarEvents,
  pruneReconciledOptimisticEvents,
  type CalendarEvent,
} from "../../src/lib/calendar"

const base = (id: string, start: string): CalendarEvent => ({
  id,
  summary: "Standup",
  start,
  end: start.replace(/T(\d{2}):/, (_, h) => `T${String(Number(h) + 1).padStart(2, "0")}:`),
  allDay: false,
  location: null,
  joinUrl: null,
  calendarId: "primary",
})

describe("calendar optimistic events", () => {
  it("merges pending events into the visible list", () => {
    const server = [base("a", "2026-12-18T10:00:00")]
    const pending = [base("optimistic:1", "2026-12-18T14:00:00")]
    const merged = mergeOptimisticCalendarEvents(server, pending)
    expect(merged.map((e) => e.id)).toEqual(["a", "optimistic:1"])
  })

  it("replaces server events when optimistic uses the same id", () => {
    const server = [base("a", "2026-12-18T10:00:00")]
    const pending = [{ ...base("a", "2026-12-18T15:00:00"), summary: "Moved" }]
    const merged = mergeOptimisticCalendarEvents(server, pending)
    expect(merged).toHaveLength(1)
    expect(merged[0].start).toBe("2026-12-18T15:00:00")
    expect(merged[0].summary).toBe("Moved")
  })

  it("treats same-id events as different when schedule diverges", () => {
    const server = [base("a", "2026-12-18T10:00:00")]
    const pending = [{ ...base("a", "2026-12-18T15:00:00") }]
    expect(calendarEventsEquivalent(server[0]!, pending[0]!)).toBe(false)
    expect(pruneReconciledOptimisticEvents(server, pending)).toEqual(pending)
  })

  it("drops reconciled optimistic copies after snapshot refresh", () => {
    const pending = [base("optimistic:1", "2026-12-18T14:00:00")]
    const server = [base("real", "2026-12-18T14:00:00")]
    expect(calendarEventsEquivalent(pending[0], server[0])).toBe(true)
    expect(pruneReconciledOptimisticEvents(server, pending)).toEqual([])
  })
})