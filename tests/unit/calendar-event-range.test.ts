import { describe, expect, it } from "vitest"
import type { CalendarEvent } from "../../src/lib/calendar"
import {
  layoutTimedBlocks,
  layoutTimedBlocksColumns,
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

  it("shows overnight tail on the morning of the next day", () => {
    const sleep = evt("sleep", "Sleep", "2026-12-19T23:00:00", "2026-12-20T07:30:00")
    const gridHeightPx = 24 * 48
    const pxPerMin = gridHeightPx / (24 * 60)
    const blocks = layoutTimedBlocks([sleep], "2026-12-20", gridHeightPx)
    expect(blocks).toHaveLength(1)
    expect(blocks[0]!.startMin).toBe(0)
    expect(blocks[0]!.endMin).toBe(7 * 60 + 30)
    expect(blocks[0]!.heightPx).toBeCloseTo((7 * 60 + 30) * pxPerMin, 1)
  })
})

function evt(
  id: string,
  summary: string,
  start: string,
  end: string,
): CalendarEvent {
  return {
    id,
    summary,
    start,
    end,
    allDay: false,
    location: null,
    joinUrl: null,
    calendarId: "cal",
  }
}

describe("layoutTimedBlocks back-to-back", () => {
  const gridHeightPx = 24 * 48
  const day = "2026-12-19"
  const pxPerMin = gridHeightPx / (24 * 60)

  it("keeps min-height blocks flush when one ends as the next starts", () => {
    const drive = evt("a", "Drive", `${day}T10:00:00`, `${day}T10:20:00`)
    const shopping = evt("b", "Shopping", `${day}T10:20:00`, `${day}T12:00:00`)
    const blocks = layoutTimedBlocks([drive, shopping], day, gridHeightPx)
    const a = blocks.find((b) => b.event.id === "a")!
    const b = blocks.find((b) => b.event.id === "b")!
    expect(a.endMin).toBe(10 * 60 + 20)
    expect(b.startMin).toBe(10 * 60 + 20)
    expect(a.topPx + a.heightPx).toBeCloseTo(b.topPx, 5)
    expect(a.heightPx).toBeGreaterThanOrEqual(18)
    expect(20 * pxPerMin).toBeLessThan(18)
  })

  it("stacks short back-to-back events in one column", () => {
    const drive = evt("a", "Drive", `${day}T10:00:00`, `${day}T10:10:00`)
    const shopping = evt("b", "Shopping", `${day}T10:10:00`, `${day}T11:00:00`)
    const layouts = layoutTimedBlocksColumns([drive, shopping], day, gridHeightPx)
    expect(layouts).toHaveLength(2)
    expect(layouts.every((l) => l.column === 0)).toBe(true)
    expect(layouts.every((l) => l.columnCount === 1)).toBe(true)
    const first = layouts.find((l) => l.event.id === "a")!
    const second = layouts.find((l) => l.event.id === "b")!
    expect(first.topPx + first.heightPx).toBeCloseTo(second.topPx, 5)
  })
})