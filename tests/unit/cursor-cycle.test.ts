import { describe, expect, it } from "vitest"
import {
  computeCursorCyclePace,
  cursorUsageNeedsAttention,
  formatCursorUsageAlert,
} from "../../src/lib/cursor-cycle"
import type { CursorUsagePlan } from "../../src/lib/cursor"

const usage: CursorUsagePlan = {
  used: 900,
  limit: 1000,
  remaining: 100,
  breakdown: null,
  totalPercentUsed: 90,
  autoPercentUsed: 90,
  apiPercentUsed: 0,
  enabled: true,
}

describe("computeCursorCyclePace", () => {
  it("returns null when billing window is invalid", () => {
    expect(computeCursorCyclePace(usage, null)).toBeNull()
    expect(
      computeCursorCyclePace(usage, {
        cycleStart: "2026-03-10",
        cycleEnd: "2026-03-01",
      }),
    ).toBeNull()
  })

  it("flags hot pace when projected usage exceeds 100%", () => {
    const pace = computeCursorCyclePace(usage, {
      cycleStart: "2026-03-01",
      cycleEnd: "2026-03-31",
      daysLeft: 15,
    })
    expect(pace).not.toBeNull()
    expect(pace!.projectedEndPercent).toBeGreaterThan(100)
    expect(pace!.onTrack).toBe(false)
  })
})

describe("cursor usage alerts", () => {
  it("needs attention when over threshold or off pace", () => {
    const pace = computeCursorCyclePace(usage, {
      cycleStart: "2026-03-01",
      cycleEnd: "2026-03-31",
      daysLeft: 15,
    })
    expect(cursorUsageNeedsAttention(usage, pace, 85)).toBe(true)
    expect(cursorUsageNeedsAttention({ ...usage, totalPercentUsed: 10 }, pace, 85)).toBe(true)
    expect(
      cursorUsageNeedsAttention(
        { ...usage, totalPercentUsed: 10 },
        { ...pace!, onTrack: true, projectedEndPercent: 40 },
        85,
      ),
    ).toBe(false)
  })

  it("formats alert labels for threshold and pace cases", () => {
    const pace = computeCursorCyclePace(usage, {
      cycleStart: "2026-03-01",
      cycleEnd: "2026-03-31",
      daysLeft: 15,
    })
    const alert = formatCursorUsageAlert(usage, pace, 85)
    expect(alert?.label).toMatch(/Cursor/)
    expect(formatCursorUsageAlert({ ...usage, totalPercentUsed: 10 }, pace, 85)?.label).toMatch(
      /hot pace/i,
    )
  })
})