/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  isElectronNotch,
  isMobileNotch,
  isPocketNotchShell,
  notchRuntime,
} from "../../src/lib/platform/runtime"
import { resolveDark, toggledLightDarkTheme } from "../../src/lib/theme"
import { clerkPublishableKey, isClerkConfigured } from "../../src/lib/clerk-config"

describe("theme.resolveDark", () => {
  it("honors explicit modes and system preference", () => {
    expect(resolveDark("dark")).toBe(true)
    expect(resolveDark("light")).toBe(false)

    const matchMedia = vi.spyOn(window, "matchMedia").mockReturnValue({
      matches: true,
      media: "",
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    } as MediaQueryList)
    expect(resolveDark("system")).toBe(true)
    matchMedia.mockReturnValue({ matches: false } as MediaQueryList)
    expect(resolveDark("system")).toBe(false)
    matchMedia.mockRestore()
  })

  it("toggles between light and dark based on resolved mode", () => {
    expect(toggledLightDarkTheme("dark")).toBe("light")
    expect(toggledLightDarkTheme("light")).toBe("dark")
  })
})

describe("notchRuntime", () => {
  const prev = window.notch

  afterEach(() => {
    window.notch = prev
  })

  it("detects electron when bridge is present", () => {
    window.notch = {} as typeof window.notch
    expect(notchRuntime()).toBe("electron")
    expect(isElectronNotch()).toBe(true)
    expect(isMobileNotch()).toBe(false)
  })

  it("treats mobile hash routes as pocket shell", () => {
    window.notch = undefined
    const prev = window.location.hash
    window.location.hash = "#/mobile/overview"
    expect(isPocketNotchShell()).toBe(true)
    window.location.hash = prev
  })
})

describe("clerk config", () => {
  it("reads publishable key from env", () => {
    vi.stubEnv("VITE_CLERK_PUBLISHABLE_KEY", "  pk_test_abc  ")
    expect(clerkPublishableKey()).toBe("pk_test_abc")
    expect(isClerkConfigured()).toBe(true)
    vi.stubEnv("VITE_CLERK_PUBLISHABLE_KEY", "")
    expect(isClerkConfigured()).toBe(false)
    vi.unstubAllEnvs()
  })
})