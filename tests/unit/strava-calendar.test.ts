import { describe, expect, it, vi } from "vitest"
import {
  buildStravaMonthCalendar,
  canGoToNextMonth,
  canGoToPrevMonth,
  earliestActivityMonth,
} from "../../src/lib/strava-calendar"

describe("strava month calendar", () => {
  it("can navigate only within activity history and not past current month", () => {
    const view = new Date(2026, 2, 1)
    const now = new Date(2026, 2, 10)
    expect(canGoToNextMonth(view, now)).toBe(false)
    expect(canGoToNextMonth(new Date(2026, 1, 1), now)).toBe(true)

    const activities = [{ id: "1", type: "Run", startDate: "2025-11-15T10:00:00Z" }]
    expect(earliestActivityMonth(activities)?.getFullYear()).toBe(2025)
    expect(canGoToPrevMonth(view, activities)).toBe(true)
    expect(canGoToPrevMonth(new Date(2025, 10, 1), activities)).toBe(false)
  })

  it("builds a 42-cell month grid with activities bucketed per day", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 2, 10, 12))
    const month = buildStravaMonthCalendar(
      [
        { id: "a", type: "Run", startDate: "2026-03-05T08:00:00Z" },
        { id: "b", type: "Ride", startDate: "2026-03-05T18:00:00Z" },
      ],
      new Date(2026, 2, 1),
    )
    expect(month.cells).toHaveLength(42)
    const fifth = month.cells.find((c) => c.date === "2026-03-05")
    expect(fifth?.activities).toHaveLength(2)
    vi.useRealTimers()
  })
})