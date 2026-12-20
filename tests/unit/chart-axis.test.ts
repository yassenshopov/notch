import { describe, expect, it } from "vitest"
import {
  formatAxisMid,
  formatSeriesAxisTickLabels,
  niceAxisBounds,
  resolveChartYDomain,
  seriesTimeSpanMs,
} from "../../src/lib/chart-axis"

describe("seriesTimeSpanMs", () => {
  it("returns delta between first and last point", () => {
    const span = seriesTimeSpanMs([
      { time: "2026-01-01T10:00:00Z" },
      { time: "2026-01-01T11:00:00Z" },
    ])
    expect(span).toBe(3_600_000)
  })

  it("returns 0 for short series", () => {
    expect(seriesTimeSpanMs([{ time: "2026-01-01T10:00:00Z" }])).toBe(0)
  })
})

describe("niceAxisBounds", () => {
  it("expands equal values and rounds to nice steps", () => {
    expect(niceAxisBounds(0, 0)).toEqual({ min: 0, max: 1 })
    const bounds = niceAxisBounds(12, 18, 4)
    expect(bounds.min).toBeLessThanOrEqual(12)
    expect(bounds.max).toBeGreaterThanOrEqual(18)
  })
})

describe("resolveChartYDomain", () => {
  it("clamps percent charts to 0–100", () => {
    const domain = resolveChartYDomain("percent", [5, 15, 95])
    expect(domain.min).toBeGreaterThanOrEqual(0)
    expect(domain.max).toBeLessThanOrEqual(100)
    expect(domain.max).toBeGreaterThan(domain.min)
  })

  it("anchors load charts at zero", () => {
    const domain = resolveChartYDomain("load", [0.2, 1.4, 0.8])
    expect(domain.min).toBe(0)
    expect(domain.max).toBeGreaterThan(1)
  })
})

describe("axis labels", () => {
  const points = [
    { time: "2026-01-01T10:00:00Z" },
    { time: "2026-01-01T10:05:00Z" },
    { time: "2026-01-01T10:10:00Z" },
  ]

  it("formats tick labels without collisions when possible", () => {
    const labels = formatSeriesAxisTickLabels(points, [0, 1, 2], "24h")
    expect(labels).toHaveLength(3)
    expect(labels.every((l) => l.length > 0)).toBe(true)
  })

  it("snaps mid tick to nice step", () => {
    const mid = formatAxisMid(0, 100)
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(100)
  })
})