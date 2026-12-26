import { describe, expect, it } from "vitest"
import { buildLastNightSleepInsights } from "../../src/lib/sleep-insights"
import type { SleepSessionSummary, SleepTrendPoint } from "../../src/lib/sleep-analytics"

function night(partial: Partial<SleepSessionSummary> & Pick<SleepSessionSummary, "sleepStart" | "sleepEnd">): SleepSessionSummary {
  return {
    id: "n1",
    durationMs: partial.durationMs ?? 7 * 3_600_000,
    stages: partial.stages ?? { deep: 20, light: 55, rem: 20, awake: 5 },
    ...partial,
  }
}

function trendPoint(
  hours: number,
  stages: SleepSessionSummary["stages"],
  time: string,
): SleepTrendPoint {
  const end = new Date(time)
  const start = new Date(end.getTime() - hours * 3_600_000)
  return {
    sessionId: time,
    sleepStart: start.toISOString(),
    time,
    durationHours: hours,
    stages,
  }
}

describe("buildLastNightSleepInsights", () => {
  it("flags very short asleep time", () => {
    const n = night({
      sleepStart: "2025-12-25T01:00:00.000Z",
      sleepEnd: "2025-12-25T06:30:00.000Z",
      durationMs: 5.5 * 3_600_000,
      stages: { deep: 15, light: 55, rem: 20, awake: 10 },
    })
    const insights = buildLastNightSleepInsights({ night: n, avgStages: null, trend: [] })
    expect(insights.some((i) => i.id === "asleep-very-low")).toBe(true)
  })

  it("flags low deep and compares to personal average", () => {
    const n = night({
      sleepStart: "2025-12-25T23:00:00.000Z",
      sleepEnd: "2025-12-26T06:00:00.000Z",
      durationMs: 7 * 3_600_000,
      stages: { deep: 10, light: 60, rem: 22, awake: 8 },
    })
    const trend: SleepTrendPoint[] = [
      trendPoint(8, { deep: 22, light: 50, rem: 22, awake: 6 }, "2025-12-20T07:00:00.000Z"),
      trendPoint(8, { deep: 20, light: 52, rem: 22, awake: 6 }, "2025-12-21T07:00:00.000Z"),
      trendPoint(8, { deep: 21, light: 51, rem: 22, awake: 6 }, "2025-12-22T07:00:00.000Z"),
      trendPoint(7, n.stages, "2025-12-26T06:00:00.000Z"),
    ]
    const insights = buildLastNightSleepInsights({
      night: n,
      avgStages: { deep: 21, light: 51, rem: 22, awake: 6 },
      trend,
    })
    expect(insights.some((i) => i.id === "deep-low")).toBe(true)
    expect(insights.some((i) => i.id === "vs-avg-deep")).toBe(true)
  })

  it("notes a duration downtrend across recent nights", () => {
    const stages = { deep: 20, light: 55, rem: 20, awake: 5 }
    const trend: SleepTrendPoint[] = [
      trendPoint(8, stages, "2025-12-20T07:00:00.000Z"),
      trendPoint(8.2, stages, "2025-12-21T07:00:00.000Z"),
      trendPoint(8.1, stages, "2025-12-22T07:00:00.000Z"),
      trendPoint(7.5, stages, "2025-12-23T07:00:00.000Z"),
      trendPoint(7.2, stages, "2025-12-24T07:00:00.000Z"),
      trendPoint(6.8, stages, "2025-12-25T07:00:00.000Z"),
    ]
    const n = night({
      sleepStart: "x",
      sleepEnd: "y",
      durationMs: 6.8 * 3_600_000,
      stages,
    })
    const insights = buildLastNightSleepInsights({ night: n, avgStages: stages, trend })
    expect(insights.some((i) => i.id === "trend-duration-down")).toBe(true)
  })
})