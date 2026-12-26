import { describe, expect, it } from "vitest"
import {
  asleepDurationMs,
  buildSleepAnalytics,
  formatSleepDuration,
  formatSleepDurationWords,
  sleepDurationMs,
  sleepStageBreakdown,
  stageDurationsMs,
} from "../../src/lib/sleep-analytics"
import type { SleepSession } from "../../src/lib/notch-sleep"
import { validateSleepSessionInput } from "../../src/lib/notch-sleep"
import {
  DEFAULT_SLEEP_STAGE_COLORS,
  resolveSleepStageColors,
} from "../../src/lib/sleep-stage-colors"

function session(partial: Partial<SleepSession> & Pick<SleepSession, "sleepStart" | "sleepEnd">): SleepSession {
  return {
    id: partial.id ?? "a",
    deepPct: partial.deepPct ?? 20,
    lightPct: partial.lightPct ?? 50,
    remPct: partial.remPct ?? 20,
    createdAt: partial.createdAt ?? new Date().toISOString(),
    updatedAt: partial.updatedAt ?? new Date().toISOString(),
    ...partial,
  }
}

describe("sleep analytics", () => {
  it("computes duration and awake remainder", () => {
    const s = session({
      sleepStart: "2025-12-24T23:00:00.000Z",
      sleepEnd: "2025-12-25T07:00:00.000Z",
      deepPct: 20,
      lightPct: 50,
      remPct: 20,
    })
    expect(sleepDurationMs(s)).toBe(8 * 3_600_000)
    expect(sleepStageBreakdown(s).awake).toBe(10)
    expect(formatSleepDuration(sleepDurationMs(s))).toBe("8h")
  })

  it("derives asleep time and per-stage durations from percentages", () => {
    const stages = { deep: 20, light: 55, rem: 20, awake: 5 }
    const total = 8 * 3_600_000 + 29 * 60_000
    const asleep = asleepDurationMs(total, stages)
    expect(formatSleepDurationWords(asleep)).toBe("8 hr 4 min")
    const parts = stageDurationsMs(total, stages)
    expect(parts.awake).toBeGreaterThan(0)
    expect(parts.deep + parts.light + parts.rem + parts.awake).toBe(total)
  })

  it("summarizes trend from newest wake time", () => {
    const older = session({
      id: "1",
      sleepStart: "2025-12-22T23:00:00.000Z",
      sleepEnd: "2025-12-23T06:00:00.000Z",
    })
    const newer = session({
      id: "2",
      sleepStart: "2025-12-23T23:00:00.000Z",
      sleepEnd: "2025-12-24T07:30:00.000Z",
    })
    const analytics = buildSleepAnalytics([older, newer])
    expect(analytics.lastNight?.id).toBe("2")
    expect(analytics.trend).toHaveLength(2)
    expect(analytics.sessionCount).toBe(2)
  })

  it("merges custom sleep stage colors with defaults", () => {
    const colors = resolveSleepStageColors({ deep: "#112233" })
    expect(colors.deep).toBe("#112233")
    expect(colors.rem).toBe(DEFAULT_SLEEP_STAGE_COLORS.rem)
    expect(resolveSleepStageColors({ deep: "not-a-color" }).deep).toBe(
      DEFAULT_SLEEP_STAGE_COLORS.deep,
    )
  })

  it("validates stage totals must equal 100%", () => {
    const base = {
      sleepStart: "2025-12-24T23:00:00.000Z",
      sleepEnd: "2025-12-25T07:00:00.000Z",
    }
    expect(validateSleepSessionInput({ ...base, deepPct: 40, lightPct: 40, remPct: 30 })).toMatch(
      /add up to 100%/,
    )
    expect(validateSleepSessionInput({ ...base, deepPct: 20, lightPct: 50, remPct: 20 })).toMatch(
      /unassigned/,
    )
    expect(validateSleepSessionInput({ ...base, deepPct: 20, lightPct: 55, remPct: 25 })).toBeNull()
  })
})