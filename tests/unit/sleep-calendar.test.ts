import { describe, expect, it } from "vitest"
import {
  buildSleepMonth,
  buildSleepTrendWindow,
  defaultSelectedForMonth,
  indexSleepSessionsByWakeDay,
  localDateKeyFromDate,
  startOfMonth,
} from "../../src/lib/sleep-calendar"
import type { SleepSession } from "../../src/lib/notch-sleep"

function session(partial: Partial<SleepSession> & Pick<SleepSession, "sleepEnd">): SleepSession {
  return {
    id: partial.id ?? "1",
    sleepStart: partial.sleepStart ?? "2025-12-24T23:00:00.000Z",
    sleepEnd: partial.sleepEnd,
    deepPct: partial.deepPct ?? 20,
    lightPct: partial.lightPct ?? 50,
    remPct: partial.remPct ?? 20,
    createdAt: partial.createdAt ?? new Date().toISOString(),
    updatedAt: partial.updatedAt ?? new Date().toISOString(),
  }
}

describe("sleep calendar", () => {
  it("indexes sessions by local wake date", () => {
    const wake = new Date(2025, 11, 25, 8, 0, 0)
    const s = session({ id: "a", sleepEnd: wake.toISOString() })
    const key = localDateKeyFromDate(wake)
    expect(indexSleepSessionsByWakeDay([s]).get(key)?.id).toBe("a")
  })

  it("keeps the latest wake when multiple sessions share a day", () => {
    const day = new Date(2025, 11, 20, 12, 0, 0)
    const key = localDateKeyFromDate(day)
    const early = session({
      id: "early",
      sleepEnd: new Date(2025, 11, 20, 7, 0, 0).toISOString(),
    })
    const late = session({
      id: "late",
      sleepEnd: new Date(2025, 11, 20, 9, 30, 0).toISOString(),
    })
    expect(indexSleepSessionsByWakeDay([early, late]).get(key)?.id).toBe("late")
  })

  it("does not default selection to the 1st when the month is not current", () => {
    const past = startOfMonth(new Date(2024, 0, 1))
    expect(defaultSelectedForMonth(past, "2026-12-20")).toBeNull()
    const march = startOfMonth(new Date(2026, 2, 1))
    expect(defaultSelectedForMonth(march, "2026-03-08")).toBe("2026-03-08")
  })

  it("fills a 14-day window with gap slots for unlogged wake days", () => {
    const end = new Date(2025, 11, 26, 12, 0, 0)
    const logged = session({
      sleepEnd: new Date(2025, 11, 24, 7, 0, 0).toISOString(),
    })
    const window = buildSleepTrendWindow([logged], { days: 14, endDate: end })
    expect(window).toHaveLength(14)
    expect(window.filter((s) => s.point != null)).toHaveLength(1)
    expect(window.find((s) => s.wakeDateKey === "2025-12-24")?.point?.sessionId).toBe("1")
    expect(window.find((s) => s.wakeDateKey === "2025-12-25")?.point).toBeNull()
    expect(window[0]?.wakeDateKey).toBe("2025-12-13")
    expect(window[13]?.wakeDateKey).toBe("2025-12-26")
  })

  it("builds a 42-cell month with summaries on logged days", () => {
    const view = new Date(2025, 11, 1, 12, 0, 0)
    const logged = session({
      sleepEnd: new Date(2025, 11, 10, 7, 0, 0).toISOString(),
    })
    const month = buildSleepMonth([logged], view)
    expect(month.cells).toHaveLength(42)
    const withData = month.cells.filter((c) => c.summary != null)
    expect(withData).toHaveLength(1)
    expect(withData[0]?.date).toBe("2025-12-10")
  })
})