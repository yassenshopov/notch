import { describe, expect, it } from "vitest"
import {
  shouldShowIntegrationBootSkeleton,
  shouldShowIntegrationSetup,
} from "../../src/lib/integration-panel-state"

describe("integration-panel-state", () => {
  it("hides setup UI while loading", () => {
    expect(shouldShowIntegrationSetup(false, true)).toBe(false)
    expect(shouldShowIntegrationSetup(false, false)).toBe(true)
    expect(shouldShowIntegrationSetup(true, true)).toBe(false)
  })

  it("shows boot skeleton only on desktop while loading without data", () => {
    expect(shouldShowIntegrationBootSkeleton(true, true, false)).toBe(true)
    expect(shouldShowIntegrationBootSkeleton(true, true, true)).toBe(false)
    expect(shouldShowIntegrationBootSkeleton(false, true, false)).toBe(false)
  })
})