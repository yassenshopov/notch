import { describe, expect, it, vi } from "vitest"
import { canReadIntegrationsFromSupabase } from "../../src/lib/mobile-supabase-read"

vi.mock("../../src/lib/platform/runtime", () => ({
  isMobileNotch: () => true,
  isPocketNotchShell: () => true,
}))

vi.mock("../../src/lib/platform/electron-bridge", () => ({
  hasElectronBridge: () => false,
}))

vi.mock("../../src/lib/clerk-supabase", () => ({
  isClerkSupabaseConfigured: () => true,
}))

describe("canReadIntegrationsFromSupabase", () => {
  it("is true on android without electron bridge when supabase env is set", () => {
    expect(canReadIntegrationsFromSupabase()).toBe(true)
  })
})