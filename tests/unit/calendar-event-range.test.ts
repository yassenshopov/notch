import { describe, expect, it } from "vitest"
import type { CalendarEvent } from "../../src/lib/calendar"
import {
  layoutTimedBlocks,
  localDateTimeFromDayAndMinutes,
  normalizedEventRangeFromDay,
} from "../../src/lib/calendar-views"

describe("normalizedEventRangeFromDay", () => {
  it("keeps same-day range", () => {
    const { start, end } = normalizedEventRangeFromDay("2026-12-19", 600, 720)
    expect(start).toBe("2026-12-19T10:00:00")
    expect(end).toBe("2026-12-19T12:00:00")
  })

  it("rolls end to next day when dragging to midnight", () => {
    const { start, end } = normalizedEventRangeFromDay("2026-12-19", 18 * 60, 24 * 60)
    expect(start).toBe("2026-12-19T18:00:00")
    expect(end).toBe("2026-12-20T00:00:00")
  })

  it("never emits hour 24", () => {
    expect(localDateTimeFromDayAndMinutes("2026-12-19", 24 * 60)).toBe("2026-12-20T00:00:00")
  })
})

describe("layoutTimedBlocks overnight", () => {
  const party: CalendarEvent = {
    id: "cal:party",
    summary: "Party",
    start: "2026-12-19T18:00:00",
    end: "2026-12-20T00:00:00",
    allDay: false,
    location: null,
    joinUrl: null,
    calendarId: "cal",
  }

  it("spans until end of day when end is midnight next day", () => {
    const gridHeightPx = 24 * 48
    const blocks = layoutTimedBlocks([party], "2026-12-19", gridHeightPx)
    expect(blocks).toHaveLength(1)
    const pxPerMin = gridHeightPx / (24 * 60)
    expect(blocks[0]!.heightPx).toBeCloseTo(6 * 60 * pxPerMin, 1)
  })
})