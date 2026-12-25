import { describe, expect, it } from "vitest"
import { MINT_PANEL_GREEN } from "../../src/lib/mint-theme"
import { PI_PANEL_RED } from "../../src/lib/pi-theme"
import {
  collapsedShellSize,
  earPadsForPlacement,
  SHELL_EDGE_INSET,
} from "../../src/lib/notch-shell-metrics"

describe("panel brand colors", () => {
  it("exposes stable Mint and Pi accent hex values", () => {
    expect(MINT_PANEL_GREEN).toMatch(/^#[0-9a-fA-F]{6}$/)
    expect(PI_PANEL_RED).toMatch(/^#[0-9a-fA-F]{6}$/)
  })
})

describe("notch shell metrics", () => {
  it("applies symmetric edge inset for floating pills", () => {
    expect(SHELL_EDGE_INSET).toBeGreaterThan(0)
    expect(earPadsForPlacement("top", "pill")).toEqual({
      start: SHELL_EDGE_INSET,
      end: SHELL_EDGE_INSET,
    })
    expect(earPadsForPlacement("left", "pill")).toEqual({
      start: SHELL_EDGE_INSET,
      end: SHELL_EDGE_INSET,
    })
  })

  it("sizes side-docked shells swapping width/height", () => {
    const top = collapsedShellSize(200, 40, "top", "pill")
    const left = collapsedShellSize(200, 40, "left", "pill")
    expect(top.shellW).toBeGreaterThan(top.shellH)
    expect(left.shellH).toBeGreaterThan(left.shellW)
  })
})