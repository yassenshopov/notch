/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it } from "vitest"
import { clampFixedTooltipPosition } from "../../src/lib/chart-tooltip-position"

describe("clampFixedTooltipPosition", () => {
  beforeEach(() => {
    Object.defineProperty(window, "innerWidth", { value: 800, configurable: true })
    Object.defineProperty(window, "innerHeight", { value: 600, configurable: true })
  })

  it("keeps tooltip inside viewport horizontally", () => {
    const pos = clampFixedTooltipPosition(10, 200, { width: 200, height: 40 })
    expect(pos.left).toBeGreaterThanOrEqual(8 + 100)
    expect(pos.transform).toBe("translateX(-50%)")
  })

  it("flips below anchor when preferAbove would clip top", () => {
    const pos = clampFixedTooltipPosition(400, 5, { width: 120, height: 80 }, { preferAbove: true })
    expect(pos.top).toBeGreaterThan(5)
  })
})