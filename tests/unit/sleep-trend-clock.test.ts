import { describe, expect, it } from "vitest"
import { buildSleepTrendWindow } from "../../src/lib/sleep-calendar"
import type { SleepSession } from "../../src/lib/notch-sleep"
import {
  buildSleepClockAxis,
  minuteToVerticalFraction,
  wakeRelativeMinutes,
} from "../../src/lib/sleep-trend-clock"

function session(partial: Partial<SleepSession> & Pick<SleepSession, "sleepStart" | "sleepEnd">): SleepSession {
  return {
    id: partial.id ?? "1",
    deepPct: 20,
    lightPct: 55,
    remPct: 20,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...partial,
  }
}

describe("sleep trend clock", () => {
  it("measures sleep start before wake-day midnight as negative minutes", () => {
    const wakeKey = "2025-12-26"
    const start = new Date(2025, 11, 25, 23, 30, 0).toISOString()
    expect(wakeRelativeMinutes(start, wakeKey)).toBe(-30)
    const end = new Date(2025, 11, 26, 7, 0, 0).toISOString()
    expect(wakeRelativeMinutes(end, wakeKey)).toBe(7 * 60)
  })

  it("places bedtime at the top of the chart and wake toward the bottom", () => {
    const end = new Date(2025, 11, 26, 12, 0, 0)
    const s = session({
      sleepStart: new Date(2025, 11, 25, 22, 0, 0).toISOString(),
      sleepEnd: new Date(2025, 11, 26, 7, 0, 0).toISOString(),
    })
    const window = buildSleepTrendWindow([s], { days: 3, endDate: end })
    const axis = buildSleepClockAxis(window)
    const slot = window.find((w) => w.point)?.point!
    const wakeKey = "2025-12-26"
    const wakeFrac = minuteToVerticalFraction(wakeRelativeMinutes(slot.time, wakeKey), axis)
    const sleepFrac = minuteToVerticalFraction(
      wakeRelativeMinutes(slot.sleepStart, wakeKey),
      axis,
    )
    expect(sleepFrac).toBeLessThan(wakeFrac)
  })

  it("uses a tight Y range from logged bed and wake times", () => {
    const end = new Date(2025, 11, 26, 12, 0, 0)
    const s = session({
      sleepStart: new Date(2025, 11, 25, 23, 15, 0).toISOString(),
      sleepEnd: new Date(2025, 11, 26, 7, 30, 0).toISOString(),
    })
    const window = buildSleepTrendWindow([s], { days: 3, endDate: end })
    const axis = buildSleepClockAxis(window)
    expect(axis.yMax - axis.yMin).toBeLessThan(12 * 60)
    expect(axis.yMin).toBeGreaterThanOrEqual(-4 * 60) // not forced to 6 PM
    expect(axis.yMax).toBeLessThanOrEqual(9 * 60)
  })
})