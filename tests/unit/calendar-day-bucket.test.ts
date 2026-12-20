import { describe, expect, it } from "vitest"
import { eventsOnDay, eventLocalDayKey, type CalendarEvent } from "../../src/lib/calendar"

const sleepUtc = "2026-12-18T23:48:00.000Z"

const timed = (start: string, end = "2026-12-19T08:24:00.000Z"): CalendarEvent => ({
  id: "cal:sleep",
  summary: "Sleep",
  start,
  end,
  allDay: false,
  location: null,
  joinUrl: null,
})

describe("calendar day bucketing", () => {
  it("uses local calendar date for UTC timed starts", () => {
    const event = timed(sleepUtc)
    const localDay = eventLocalDayKey(event)
    expect(localDay).toBe(
      (() => {
        const d = new Date(sleepUtc)
        const y = d.getFullYear()
        const m = String(d.getMonth() + 1).padStart(2, "0")
        const day = String(d.getDate()).padStart(2, "0")
        return `${y}-${m}-${day}`
      })(),
    )
    expect(eventsOnDay([event], localDay)).toEqual([event])
    expect(eventsOnDay([event], sleepUtc.slice(0, 10))).toHaveLength(
      localDay === sleepUtc.slice(0, 10) ? 1 : 0,
    )
  })

  it("keeps naive local datetime on the same sheet day", () => {
    const event = timed("2026-12-19T01:48:00")
    expect(eventLocalDayKey(event)).toBe("2026-12-19")
    expect(eventsOnDay([event], "2026-12-19")).toEqual([event])
  })

  it("excludes timed events whose end is exactly the next midnight", () => {
    const event = timed("2026-12-19T18:00:00", "2026-12-20T00:00:00")
    expect(eventsOnDay([event], "2026-12-19")).toEqual([event])
    expect(eventsOnDay([event], "2026-12-20")).toHaveLength(0)
  })

  it("includes timed events on every local day they overlap", () => {
    const event = timed("2026-12-19T22:00:00", "2026-12-21T07:00:00")
    expect(eventsOnDay([event], "2026-12-19")).toEqual([event])
    expect(eventsOnDay([event], "2026-12-20")).toEqual([event])
    expect(eventsOnDay([event], "2026-12-21")).toEqual([event])
    expect(eventsOnDay([event], "2026-12-18")).toHaveLength(0)
    expect(eventsOnDay([event], "2026-12-22")).toHaveLength(0)
  })
})