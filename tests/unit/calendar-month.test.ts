import { describe, expect, it, vi } from "vitest"
import type { CalendarEvent } from "../../src/lib/calendar"
import {
  buildCalendarMonth,
  dateInMonth,
  defaultSelectedForMonth,
  startOfMonth,
} from "../../src/lib/calendar-month"

const eventOn = (startDay: string, spanDays = 1): CalendarEvent => {
  const end = new Date(`${startDay}T12:00:00`)
  end.setDate(end.getDate() + spanDays)
  const endKey = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, "0")}-${String(end.getDate()).padStart(2, "0")}`
  return {
    id: `e:${startDay}`,
    summary: "Meet",
    start: `${startDay}T12:00:00`,
    end: `${endKey}T12:00:00`,
    allDay: true,
    location: null,
    joinUrl: null,
  }
}

describe("buildCalendarMonth", () => {
  it("lays out 42 cells with leading/trailing padding and counts events per day", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 2, 15, 12))

    const view = startOfMonth(new Date(2026, 2, 1))
    const month = buildCalendarMonth(
      [eventOn("2026-03-05"), eventOn("2026-03-05"), eventOn("2026-03-20")],
      view,
    )

    expect(month.cells).toHaveLength(42)
    const inMonth = month.cells.filter((c) => c.inMonth)
    expect(inMonth).toHaveLength(31)
    const fifth = month.cells.find((c) => c.date === "2026-03-05")
    expect(fifth?.eventCount).toBe(2)
    expect(fifth?.isToday).toBe(false)
    const today = month.cells.find((c) => c.isToday)
    expect(today?.date).toBe("2026-03-15")

    vi.useRealTimers()
  })

  it("counts multi-day all-day events on each covered day", () => {
    const view = startOfMonth(new Date(2026, 2, 1))
    const month = buildCalendarMonth([eventOn("2026-03-04", 3)], view)
    expect(month.cells.find((c) => c.date === "2026-03-04")?.eventCount).toBe(1)
    expect(month.cells.find((c) => c.date === "2026-03-05")?.eventCount).toBe(1)
    expect(month.cells.find((c) => c.date === "2026-03-06")?.eventCount).toBe(1)
    expect(month.cells.find((c) => c.date === "2026-03-07")?.eventCount).toBe(0)
  })
})

describe("month date helpers", () => {
  it("dateInMonth matches year-month prefix", () => {
    const march = new Date(2026, 2, 1)
    expect(dateInMonth("2026-03-12", march)).toBe(true)
    expect(dateInMonth("2026-04-01", march)).toBe(false)
  })

  it("defaultSelectedForMonth prefers previous when still in month, else today, else first", () => {
    const march = new Date(2026, 2, 1)
    expect(defaultSelectedForMonth(march, "2026-03-08")).toBe("2026-03-08")
    expect(defaultSelectedForMonth(march, "2026-02-28")).toMatch(/^2026-03-/)
  })
})