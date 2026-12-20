import { describe, expect, it } from "vitest"
import { defaultSettings } from "../../src/config/settings"
import { DESKTOP_NAV_PANELS } from "../../src/lib/panel-routing"
import { clampSlot } from "../../src/lib/notch-placement-grid"
import { parsePanelId } from "../../src/lib/desktop-route"

describe("defaultSettings invariants", () => {
  it("keeps expanded window usable and placement slot in range", () => {
    expect(defaultSettings.expanded.width).toBeGreaterThanOrEqual(380)
    expect(defaultSettings.expanded.height).toBeGreaterThanOrEqual(580)
    expect(clampSlot(defaultSettings.placement.edge, defaultSettings.placement.slot)).toBe(
      defaultSettings.placement.slot,
    )
  })

  it("uses positive poll intervals for integrations", () => {
    expect(defaultSettings.refreshIntervalMs).toBeGreaterThan(0)
    expect(defaultSettings.spotify.pollIntervalMs).toBeGreaterThan(0)
    expect(defaultSettings.calendar.pollIntervalMs).toBeGreaterThan(0)
  })

  it("covers desktop nav panels that parsePanelId recognizes", () => {
    for (const panel of DESKTOP_NAV_PANELS) {
      expect(parsePanelId(panel)).toBe(panel)
    }
  })
})