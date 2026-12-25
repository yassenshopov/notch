import { describe, expect, it } from "vitest"
import { collapsedShellOrigin, transformOriginForPlacement } from "../../src/lib/notch-anchor"
import { collapsedContentDimensions, isCornerForm } from "../../src/lib/notch-collapsed-size"
import {
  expandedWindowPadding,
  expandedWindowPixelSize,
} from "../../src/lib/notch-expanded-chrome"
import {
  notchShellFill,
  notchShellGlassExtras,
  notchUsesGlassSurface,
} from "../../src/lib/notch-glass-chrome"
import { notchShellRadii } from "../../src/lib/notch-shell-radii"
import {
  clampSlot,
  fractionForSlot,
  resolveForm,
  withPlacementForm,
} from "../../src/lib/notch-placement-grid"
import type { NotchPlacement } from "../../src/config/settings"

describe("notch placement grid (renderer)", () => {
  it("clamps slots and uses a pill at every slot", () => {
    expect(clampSlot("top", -5)).toBe(0)
    const max = clampSlot("top", 99_999)
    expect(resolveForm("top", 0)).toBe("pill")
    expect(resolveForm("top", max)).toBe("pill")
    expect(resolveForm("left", 0)).toBe("pill")
    expect(resolveForm("top", Math.floor(max / 2))).toBe("pill")
  })

  it("places fractions between 0 and 1", () => {
    const f = fractionForSlot("top", 0)
    expect(f).toBeGreaterThanOrEqual(0)
    expect(f).toBeLessThanOrEqual(1)
  })

  it("withPlacementForm fills form from edge/slot", () => {
    const placement = withPlacementForm({ displayId: 1, edge: "top", slot: 0 })
    expect(placement.form).toBe("pill")
  })
})

describe("collapsed shell geometry", () => {
  it("squares corner forms to max side", () => {
    expect(isCornerForm("corner-tl")).toBe(true)
    expect(collapsedContentDimensions("pill", 120, 40)).toEqual({ width: 120, height: 40 })
    expect(collapsedContentDimensions("corner-tl", 120, 40)).toEqual({ width: 120, height: 120 })
  })

  it("anchors top-center within viewport", () => {
    const placement: NotchPlacement = {
      displayId: null,
      edge: "top",
      slot: withPlacementForm({ displayId: null, edge: "top", slot: 99 }).slot,
      form: "pill",
    }
    const centerSlot = fractionForSlot("top", placement.slot)
    const origin = collapsedShellOrigin(placement, 1920, 1080, 200, 40)
    expect(origin.left).toBeGreaterThanOrEqual(0)
    expect(origin.top).toBe(0)
    expect(transformOriginForPlacement("top", "pill")).toBe("top center")
    expect(centerSlot).toBeTypeOf("number")
  })
})

describe("expanded window chrome", () => {
  it("swaps dimensions for side-docked edges", () => {
    const top = expandedWindowPixelSize(400, 600, "top")
    const left = expandedWindowPixelSize(400, 600, "left")
    expect(top.width).not.toBe(left.width)
    expect(top.height).not.toBe(left.height)
    expect(expandedWindowPadding("left").paddingLeft).toBeGreaterThan(0)
  })
})

describe("notchShellRadii", () => {
  it("rounds all corners for collapsed pill shells", () => {
    const radii = notchShellRadii("pill", false, 40, 152)
    expect(radii.borderTopLeftRadius).toBe(20)
    expect(radii.borderTopRightRadius).toBe(20)
    expect(radii.borderBottomLeftRadius).toBe(20)
    expect(radii.borderBottomRightRadius).toBe(20)
  })
})

describe("notch glass chrome", () => {
  it("uses frosted glass unless album-themed", () => {
    expect(notchUsesGlassSurface(false)).toBe(true)
    expect(notchUsesGlassSurface(true)).toBe(false)
    expect(notchShellFill(true, true, "#112233")).toBe("#112233")
    expect(notchShellFill(true, false, "#112233")).toContain("rgba")
  })

  it("applies blur and elevation on glass shells", () => {
    expect(notchShellGlassExtras(false).backdropFilter).toContain("blur")
    expect(notchShellGlassExtras(true).border).toContain("rgba")
  })
})