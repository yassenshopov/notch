import { describe, expect, it } from "vitest"
import type { CalendarEvent } from "../../src/lib/calendar"
import {
  YEAR_TABLE_DAY_COLUMNS,
  anchorLabel,
  buildCalendarYearTable,
  daysInMonth,
  shiftAnchor,
  startOfYear,
} from "../../src/lib/calendar-views"

const sample: CalendarEvent[] = [
  {
    id: "cal:1",
    summary: "Meet",
    start: "2026-02-01T10:00:00",
    end: "2026-02-01T11:00:00",
    allDay: false,
    location: null,
    joinUrl: null,
  },
]

describe("calendar year table", () => {
  it("has 12 month rows and 31 day columns", () => {
    const table = buildCalendarYearTable([], startOfYear(new Date("2026-06-15")))
    expect(table.year).toBe(2026)
    expect(table.months).toHaveLength(12)
    expect(table.months[0].days).toHaveLength(YEAR_TABLE_DAY_COLUMNS)
    expect(table.months[1].days[28].inMonth).toBe(false)
    expect(daysInMonth(2026, 1)).toBe(28)
  })

  it("counts events per day cell", () => {
    const table = buildCalendarYearTable(sample, startOfYear(new Date("2026-01-01")))
    expect(table.months[1].days[0].eventCount).toBe(1)
    expect(table.months[0].days[0].eventCount).toBe(0)
  })

  it("shifts anchor by year", () => {
    const anchor = startOfYear(new Date("2026-03-10"))
    const next = shiftAnchor("year", anchor, 1)
    expect(next.getFullYear()).toBe(2027)
    expect(anchorLabel("year", anchor)).toBe("2026")
  })
})